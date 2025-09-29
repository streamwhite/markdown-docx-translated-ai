import cliProgress from 'cli-progress';
import pMap from 'p-map';
import { DEFAULT_OPTIONS } from '../constants.js';
import { convertDocxToMarkdown } from '../converters/docx-to-markdown.js';
import {
  convertMarkdownToDocx,
  generateDocxOptions,
} from '../converters/markdown-to-docx-alternative.js';
import { parseMarkdownSections } from '../parser.js';
import { translateSections } from '../translator.js';
import {
  DocxFileInfo,
  DocxTranslationOptions,
  DocxTranslationResult,
} from '../types/docx.js';
import { mergeSectionsToMarkdown } from '../utils.js';
import { createDocxOutputPath, getFileSizeInMB } from '../utils/docx.js';

export async function translateDocxFile(
  fileInfo: DocxFileInfo,
  options: DocxTranslationOptions
): Promise<DocxTranslationResult> {
  const { filePath, relativePath, fileType } = fileInfo;

  try {
    if (fileType === 'md') {
      return await translateMarkdownFile(fileInfo, options);
    }

    return await translateDocxFileInternal(fileInfo, options);
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error';
    console.error(`❌ Failed to translate ${relativePath}: ${errorMessage}`);

    return {
      filePath,
      relativePath,
      success: false,
      error: errorMessage,
      fileType,
    };
  }
}

async function translateDocxFileInternal(
  fileInfo: DocxFileInfo,
  options: DocxTranslationOptions
): Promise<DocxTranslationResult> {
  const { filePath, relativePath } = fileInfo;

  // Step 1: Convert .docx to markdown
  const conversionResult = await convertDocxToMarkdown(
    filePath,
    options.docxOptions
  );

  // Step 2: Parse markdown into sections
  const sections = parseMarkdownSections(
    conversionResult.markdown,
    DEFAULT_OPTIONS
  );

  // Step 3: Translate sections using existing translation logic
  const translatedSections = await translateSections(sections, {
    targetLanguage: options.targetLanguage,
    sourceLanguage: options.sourceLanguage,
    model: options.model,
    batchSize: options.batchSize,
    maxConcurrency: options.maxConcurrency,
    rateLimitDelay: options.rateLimitDelay,
    maxRetries: options.maxRetries,
    retryDelay: options.retryDelay,
  });

  // Step 4: Merge translated sections back to markdown
  const translatedMarkdown = mergeSectionsToMarkdown(translatedSections);

  // Step 5: Convert translated markdown to .docx
  const outputPath = createDocxOutputPath(
    options.outputFolder,
    options.targetLanguage,
    relativePath,
    options.originalLanguageCode
  );

  const docxOptions = generateDocxOptions(
    undefined, // original title
    options.targetLanguage
  );

  await convertMarkdownToDocx(translatedMarkdown, outputPath, docxOptions);

  return {
    filePath,
    relativePath,
    success: true,
    outputPath,
    sectionsTranslated: translatedSections.length,
    fileType: 'docx',
    conversionWarnings: conversionResult.warnings,
  };
}

async function translateMarkdownFile(
  fileInfo: DocxFileInfo,
  options: DocxTranslationOptions
): Promise<DocxTranslationResult> {
  const { filePath, relativePath } = fileInfo;

  // Read markdown file
  const { readMarkdownFile } = await import('../utils.js');
  const content = readMarkdownFile(filePath);

  // Parse and translate
  const sections = parseMarkdownSections(content, DEFAULT_OPTIONS);
  const translatedSections = await translateSections(sections, {
    targetLanguage: options.targetLanguage,
    sourceLanguage: options.sourceLanguage,
    model: options.model,
    batchSize: options.batchSize,
    maxConcurrency: options.maxConcurrency,
    rateLimitDelay: options.rateLimitDelay,
    maxRetries: options.maxRetries,
    retryDelay: options.retryDelay,
  });

  // Convert to .docx
  const translatedMarkdown = mergeSectionsToMarkdown(translatedSections);
  const outputPath = createDocxOutputPath(
    options.outputFolder,
    options.targetLanguage,
    relativePath,
    options.originalLanguageCode
  );

  const docxOptions = generateDocxOptions(undefined, options.targetLanguage);

  await convertMarkdownToDocx(translatedMarkdown, outputPath, docxOptions);

  return {
    filePath,
    relativePath,
    success: true,
    outputPath,
    sectionsTranslated: translatedSections.length,
    fileType: 'md',
  };
}

export async function translateDocxFolder(
  files: DocxFileInfo[],
  options: DocxTranslationOptions
): Promise<DocxTranslationResult[]> {
  const {
    concurrency = 3,
    maxConcurrency = 5,
    rateLimitDelay = 1000,
    batchSize = 5,
    maxFileSize = 1024 * 1024, // 1MB default
  } = options;

  console.log(
    `🔄 Starting .docx folder translation: ${files.length} files, ${concurrency} concurrent processes`
  );

  const results: DocxTranslationResult[] = [];
  let processedCount = 0;

  // Create progress bar
  const fileProgressBar = new cliProgress.SingleBar({
    format:
      'File Progress |{bar}| {percentage}% | {value}/{total} files | ETA: {eta}s | Current: {filename}',
    barCompleteChar: '\u2588',
    barIncompleteChar: '\u2591',
    hideCursor: true,
  });

  fileProgressBar.start(files.length, 0);

  // Process files with concurrency control
  const processFile = async (
    fileInfo: DocxFileInfo,
    index: number
  ): Promise<DocxTranslationResult> => {
    // Staggered start to reduce API burst
    if (rateLimitDelay && rateLimitDelay > 0 && concurrency > 0) {
      const staggerMs = (index % concurrency) * rateLimitDelay;
      if (staggerMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, staggerMs));
      }
    }

    const { filePath, relativePath } = fileInfo;

    try {
      // Update progress bar
      fileProgressBar.update(processedCount, {
        filename:
          relativePath.length > 30
            ? '...' + relativePath.slice(-27)
            : relativePath,
      });

      // Check file size
      const fileSize = getFileSizeInMB(filePath);
      if (fileSize > maxFileSize / (1024 * 1024)) {
        console.log(
          `⚠️  Large file detected (${fileSize.toFixed(2)}MB), processing...`
        );
      }

      const result = await translateDocxFile(fileInfo, options);

      processedCount++;
      fileProgressBar.update(processedCount, {
        filename:
          relativePath.length > 30
            ? '...' + relativePath.slice(-27)
            : relativePath,
      });

      return result;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Failed to translate ${relativePath}: ${errorMessage}`);

      return {
        filePath,
        relativePath,
        success: false,
        error: errorMessage,
        fileType: fileInfo.fileType,
      };
    }
  };

  // Process all files concurrently
  const fileResults = await pMap(
    files,
    (fileInfo: DocxFileInfo, index: number) => processFile(fileInfo, index),
    { concurrency }
  );

  results.push(...fileResults);
  fileProgressBar.stop();

  console.log(
    `✅ .docx folder translation completed! Processed ${results.length} files.`
  );

  return results;
}
