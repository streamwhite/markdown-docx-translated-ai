import cliProgress from 'cli-progress';
import { config } from 'dotenv';
import { statSync } from 'fs';
import OpenAI from 'openai';
import pMap from 'p-map';
import { TranslationCache } from './cache/translation-cache.js';
import { parseMarkdownSections } from './parser.js';
import {
  createLanguageFolderStructure,
  FileInfo,
  mergeSectionsToMarkdown,
  readMarkdownFile,
  writeMarkdownFile,
} from './utils.js';

// Load environment variables from .env file
config();

const openai = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1/',
  apiKey: process.env.OPENROUTER_API_KEY || '<OPENROUTER_API_KEY>',
  defaultHeaders: {
    'HTTP-Referer': process.env.SITE_URL || 'mark-json-mark.com',
    'X-Title': process.env.SITE_NAME || 'mark-json-mark',
  },
});

// Global cache instance
const translationCache = new TranslationCache();

export interface TranslationOptions {
  targetLanguage: string;
  sourceLanguage?: string;
  model?: string;
  batchSize?: number;
  maxConcurrency?: number;
  rateLimitDelay?: number;
  maxRetries?: number;
  retryDelay?: number;
}

// Intelligent section batching - groups small sections together
function createIntelligentBatches(
  sections: Array<{ content: string; level?: number }>,
  batchSize: number,
  maxContentLength: number = 4000
): Array<Array<{ content: string; level?: number }>> {
  const batches: Array<Array<{ content: string; level?: number }>> = [];
  let currentBatch: Array<{ content: string; level?: number }> = [];
  let currentBatchLength = 0;

  for (const section of sections) {
    const sectionTextLength = getTextLengthExcludingImages(section.content);

    // If adding this section would exceed batch size or content length limit,
    // start a new batch
    if (
      currentBatch.length >= batchSize ||
      (currentBatchLength + sectionTextLength > maxContentLength &&
        currentBatch.length > 0)
    ) {
      if (currentBatch.length > 0) {
        batches.push([...currentBatch]);
        currentBatch = [];
        currentBatchLength = 0;
      }
    }

    currentBatch.push(section);
    currentBatchLength += sectionTextLength;
  }

  // Add the last batch if it has content
  if (currentBatch.length > 0) {
    batches.push([...currentBatch]);
  }

  return batches;
}

// Function to get text content length excluding images
function getTextLengthExcludingImages(content: string): number {
  // Remove all image markdown syntax and base64 data
  let withoutImages = content
    // Remove image markdown: ![alt](data:image/...)
    .replace(/!\[.*?\]\(data:image\/[^)]+\)/g, '')
    // Remove any remaining base64 data URLs
    .replace(/data:[^;]+;base64,[A-Za-z0-9+/=]+/g, '')
    // Remove any long base64 strings (more than 100 characters)
    .replace(/[A-Za-z0-9+/=]{100,}/g, '')
    // Remove any lines that are mostly base64 characters
    .replace(/^[A-Za-z0-9+/=]{50,}$/gm, '');

  return withoutImages.length;
}

// Function to split content that's too long into smaller chunks
function splitLongContent(content: string, maxLength: number = 2000): string[] {
  // Check text length excluding images
  const textLength = getTextLengthExcludingImages(content);

  if (textLength <= maxLength) {
    return [content];
  }

  const chunks: string[] = [];
  const lines = content.split('\n');
  let currentChunk = '';
  let currentTextLength = 0;

  for (const line of lines) {
    const lineTextLength = getTextLengthExcludingImages(line);

    // If adding this line would exceed the text limit, start a new chunk
    if (
      currentTextLength + lineTextLength > maxLength &&
      currentChunk.length > 0
    ) {
      chunks.push(currentChunk.trim());
      currentChunk = line;
      currentTextLength = lineTextLength;
    } else {
      currentChunk += (currentChunk.length > 0 ? '\n' : '') + line;
      currentTextLength += lineTextLength;
    }
  }

  // Add the last chunk if it has content
  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }

  return chunks;
}

// Retry mechanism with exponential backoff
async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;

      if (attempt === maxRetries) {
        throw lastError;
      }

      // Check if it's a retryable error
      const isRetryable =
        error instanceof Error &&
        (error.message.includes('429') || // Rate limit
          error.message.includes('500') || // Server error
          error.message.includes('502') || // Bad gateway
          error.message.includes('503') || // Service unavailable
          error.message.includes('timeout') ||
          error.message.includes('ECONNRESET') ||
          error.message.includes('ENOTFOUND'));

      if (!isRetryable) {
        throw lastError;
      }

      // Calculate delay with exponential backoff and jitter
      const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 1000;
      console.log(
        `Retry attempt ${attempt + 1}/${maxRetries} in ${Math.round(
          delay
        )}ms...`
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError!;
}

// Batch translation function for multiple sections
export async function translateSectionsBatch(
  sections: Array<{ content: string; level?: number }>,
  options: TranslationOptions
): Promise<Array<{ content: string; level?: number }>> {
  const {
    targetLanguage,
    sourceLanguage = 'auto',
    model = 'openai/gpt-4o-mini',
    batchSize = 5,
    maxRetries = 3,
    retryDelay = 1000,
  } = options;

  // Check if API key is available
  const apiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === '<OPENROUTER_API_KEY>') {
    throw new Error(
      'API key not found. Please set OPENROUTER_API_KEY or OPENAI_API_KEY environment variable.\n' +
        'Example: export OPENROUTER_API_KEY="your-api-key-here"'
    );
  }

  // Use intelligent batching to group sections optimally
  const batches = createIntelligentBatches(sections, batchSize);

  console.log(
    `Processing ${sections.length} sections in ${batches.length} batches of up to ${batchSize} sections each`
  );

  const translatedSections: Array<{ content: string; level?: number }> = [];

  // Create progress bar for batches
  const batchProgressBar = new cliProgress.SingleBar({
    format:
      'Batch Progress |{bar}| {percentage}% | {value}/{total} batches | ETA: {eta}s',
    barCompleteChar: '\u2588',
    barIncompleteChar: '\u2591',
    hideCursor: true,
  });

  batchProgressBar.start(batches.length, 0);

  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex];
    batchProgressBar.update(batchIndex + 1, {
      value: batchIndex + 1,
      total: batches.length,
    });

    try {
      // Check if entire batch is cached
      const batchContent = batch
        .map(
          (section, index) => `--- Section ${index + 1} ---\n${section.content}`
        )
        .join('\n\n');

      const cachedBatch = translationCache.getCachedTranslation(
        batchContent,
        targetLanguage,
        sourceLanguage,
        model
      );

      if (cachedBatch) {
        // Split the cached content back into individual sections
        const translatedSectionsInBatch = cachedBatch
          .split(/--- Section \d+ ---/)
          .slice(1) // Remove the first empty element
          .map((content, index) => ({
            content: content.trim(),
            level: batch[index]?.level,
          }));

        // Ensure we have the same number of sections
        for (let i = 0; i < batch.length; i++) {
          translatedSections.push(translatedSectionsInBatch[i] || batch[i]);
        }
        continue;
      }

      // Create a combined prompt for all sections in the batch
      const prompt = `Translate the following markdown content from ${sourceLanguage} to ${targetLanguage}.
IMPORTANT: Preserve all markdown syntax including:
- Headers (# ## ### etc.)
- Code blocks (\`\`\`language)
- Inline code (\`code\`)
- Links [text](url)
- Lists (- * +)
- Bold **text** and italic *text*
- Blockquotes (>)
- Tables
- Any other markdown formatting

Return the translated content in the same format with section separators.
Only return the translated content, no explanations or additional text.

Content to translate:
${batchContent}`;

      const completion = await withRetry(
        () =>
          openai.chat.completions.create({
            model,
            messages: [
              {
                role: 'user',
                content: prompt,
              },
            ],
            temperature: 0.3,
          }),
        maxRetries,
        retryDelay
      );

      const translatedContent =
        completion.choices[0].message.content || batchContent;

      // Cache the batch translation
      translationCache.setCachedTranslation(
        batchContent,
        translatedContent,
        targetLanguage,
        sourceLanguage,
        model
      );

      // Split the translated content back into individual sections
      const translatedSectionsInBatch = translatedContent
        .split(/--- Section \d+ ---/)
        .slice(1) // Remove the first empty element
        .map((content, index) => ({
          content: content.trim(),
          level: batch[index]?.level,
        }));

      // Ensure we have the same number of sections
      for (let i = 0; i < batch.length; i++) {
        translatedSections.push(translatedSectionsInBatch[i] || batch[i]);
      }
    } catch (error) {
      console.error(`Failed to translate batch ${batchIndex + 1}:`, error);
      // Fall back to individual translation for this batch
      for (const section of batch) {
        try {
          const translatedContent = await translateMarkdownContent(
            section.content,
            options
          );
          translatedSections.push({
            content: translatedContent,
            level: section.level,
          });
        } catch (individualError) {
          console.error('Individual translation also failed:', individualError);
          translatedSections.push(section);
        }
      }
    }
  }

  batchProgressBar.stop();
  console.log('✅ Batch translation completed!');

  return translatedSections;
}

export async function translateMarkdownContent(
  content: string,
  options: TranslationOptions
): Promise<string> {
  const {
    targetLanguage,
    sourceLanguage = 'auto',
    model = 'openai/gpt-4o-mini',
  } = options;

  // Check cache first
  const cached = translationCache.getCachedTranslation(
    content,
    targetLanguage,
    sourceLanguage,
    model
  );
  if (cached) {
    return cached;
  }

  // Check if API key is available
  const apiKey = process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === '<OPENROUTER_API_KEY>') {
    throw new Error(
      'API key not found. Please set OPENROUTER_API_KEY or OPENAI_API_KEY environment variable.\n' +
        'Example: export OPENROUTER_API_KEY="your-api-key-here"'
    );
  }

  // Create content without images for translation
  const imageMap = new Map<string, string>();
  let placeholderIndex = 0;

  const contentWithoutImages = content
    // Replace image markdown with placeholder
    .replace(/!\[.*?\]\(data:image\/[^)]+\)/g, (match) => {
      const placeholder = `[IMAGE_${placeholderIndex++}]`;
      imageMap.set(placeholder, match);
      return placeholder;
    })
    // Replace any remaining base64 data URLs with placeholder
    .replace(/data:[^;]+;base64,[A-Za-z0-9+/=]+/g, (match) => {
      const placeholder = `[IMAGE_DATA_${placeholderIndex++}]`;
      imageMap.set(placeholder, match);
      return placeholder;
    })
    // Replace long base64 strings with placeholder
    .replace(/[A-Za-z0-9+/=]{100,}/g, (match) => {
      const placeholder = `[LONG_BASE64_${placeholderIndex++}]`;
      imageMap.set(placeholder, match);
      return placeholder;
    })
    // Replace lines that are mostly base64 characters
    .replace(/^[A-Za-z0-9+/=]{50,}$/gm, (match) => {
      const placeholder = `[BASE64_LINE_${placeholderIndex++}]`;
      imageMap.set(placeholder, match);
      return placeholder;
    });

  const prompt = `Translate the following markdown content from ${sourceLanguage} to ${targetLanguage}.
IMPORTANT: Preserve all markdown syntax including:
- Headers (# ## ### etc.)
- Code blocks (\`\`\`language)
- Inline code (\`code\`)
- Links [text](url)
- Lists (- * +)
- Bold **text** and italic *text*
- Blockquotes (>)
- Tables
- Any other markdown formatting
- Keep all [IMAGE_X], [IMAGE_DATA_X], [LONG_BASE64_X], [BASE64_LINE_X] placeholders exactly as they are

Only return the translated content, no explanations or additional text.

Content to translate:
${contentWithoutImages}`;

  try {
    const completion = await withRetry(
      () =>
        openai.chat.completions.create({
          model,
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.3,
        }),
      options.maxRetries || 3,
      options.retryDelay || 1000
    );

    const translatedContentWithoutImages =
      completion.choices[0].message.content || contentWithoutImages;

    // Restore original image data in the translated content
    let translatedContent = translatedContentWithoutImages;
    for (const [placeholder, originalData] of imageMap) {
      translatedContent = translatedContent.replace(
        new RegExp(placeholder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
        originalData
      );
    }

    // Cache the translation
    translationCache.setCachedTranslation(
      content,
      translatedContent,
      targetLanguage,
      sourceLanguage,
      model
    );

    return translatedContent;
  } catch (error) {
    // Handle context length exceeded by splitting content
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorString = JSON.stringify(error);

    console.log('🔍 Error details:', {
      errorMessage,
      errorString: errorString.substring(0, 200) + '...',
    });

    if (
      errorMessage.includes('context_length_exceeded') ||
      errorMessage.includes('maximum context length') ||
      errorMessage.includes('128000') ||
      errorString.includes('context_length_exceeded') ||
      errorString.includes('maximum context length')
    ) {
      const textLength = getTextLengthExcludingImages(content);
      console.log(`⚠️  Content too long, splitting into smaller chunks...`);
      console.log(
        `📊 Total length: ${content.length} chars, Text length: ${textLength} chars`
      );

      // If content is mostly images (less than 10% text), skip translation
      if (textLength < content.length * 0.1) {
        console.log('📸 Content is mostly images, skipping translation');
        translationCache.setCachedTranslation(
          content,
          content,
          targetLanguage,
          sourceLanguage,
          model
        );
        return content;
      }

      const chunks = splitLongContent(content, 2000);
      const translatedChunks: string[] = [];

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const chunkTextLength = getTextLengthExcludingImages(chunk);
        console.log(
          `📝 Translating chunk ${i + 1}/${chunks.length} (${
            chunk.length
          } chars, ${chunkTextLength} text chars)...`
        );

        try {
          const translatedChunk = await translateMarkdownContent(
            chunk,
            options
          );
          translatedChunks.push(translatedChunk);
        } catch (chunkError) {
          console.warn(
            `⚠️  Failed to translate chunk ${i + 1}, using original content`
          );
          translatedChunks.push(chunk);
        }
      }

      const finalContent = translatedChunks.join('\n\n');

      // Cache the final translation
      translationCache.setCachedTranslation(
        content,
        finalContent,
        targetLanguage,
        sourceLanguage,
        model
      );

      return finalContent;
    }
    console.error('Translation error:', error);

    // Provide more helpful error messages
    if (error instanceof Error) {
      if (
        error.message.includes('401') ||
        error.message.includes('No auth credentials')
      ) {
        throw new Error(
          'Authentication failed. Please check your API key.\n' +
            'Set it with: export OPENROUTER_API_KEY="your-api-key-here"'
        );
      } else if (error.message.includes('429')) {
        throw new Error(
          'Rate limit exceeded. Please wait a moment and try again.'
        );
      } else if (error.message.includes('500')) {
        throw new Error('Server error. Please try again later.');
      } else if (
        error.message.includes('context_length_exceeded') ||
        error.message.includes('maximum context length')
      ) {
        throw new Error(
          'Content too long for translation. Please try with smaller sections or a different model.'
        );
      }
    }

    throw new Error(
      `Translation failed: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export async function translateSections(
  sections: Array<{ content: string; level?: number }>,
  options: TranslationOptions
): Promise<Array<{ content: string; level?: number }>> {
  const { batchSize = 5, maxConcurrency = 3 } = options;

  // Use batch translation for better performance
  if (sections.length > 1) {
    console.log(`Using batch translation for ${sections.length} sections...`);
    return await translateSectionsBatch(sections, options);
  }

  // For single section, use individual translation
  console.log('Translating single section...');
  try {
    const translatedContent = await translateMarkdownContent(
      sections[0].content,
      options
    );
    return [
      {
        content: translatedContent,
        level: sections[0].level,
      },
    ];
  } catch (error) {
    console.error(
      `Failed to translate section: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
    return sections;
  }
}

export interface FolderTranslationOptions extends TranslationOptions {
  outputFolder: string;
  concurrency?: number;
  maxFileSize?: number;
  originalLanguageCode?: string; // Original language code for folder naming
}

export interface FileTranslationResult {
  filePath: string;
  relativePath: string;
  success: boolean;
  error?: string;
  outputPath?: string;
  sectionsTranslated?: number;
}

export async function translateFolder(
  files: FileInfo[],
  options: FolderTranslationOptions
): Promise<FileTranslationResult[]> {
  const {
    concurrency = 3,
    maxConcurrency = 5,
    rateLimitDelay = 1000,
    batchSize = 5,
    maxFileSize = 1024 * 1024, // 1MB default
  } = options;

  console.log(
    `🔄 Starting optimized folder translation: ${files.length} files, ${concurrency} concurrent processes, batch size: ${batchSize}`
  );

  const results: FileTranslationResult[] = [];
  let processedCount = 0;

  // Create progress bar for file processing
  const fileProgressBar = new cliProgress.SingleBar({
    format:
      'File Progress |{bar}| {percentage}% | {value}/{total} files | ETA: {eta}s | Current: {filename}',
    barCompleteChar: '\u2588',
    barIncompleteChar: '\u2591',
    hideCursor: true,
  });

  fileProgressBar.start(files.length, 0);

  // Process files with enhanced concurrency control
  const processFile = async (
    fileInfo: FileInfo,
    index: number
  ): Promise<FileTranslationResult> => {
    // Optional staggered start to reduce burst rate against API
    if (rateLimitDelay && rateLimitDelay > 0 && concurrency > 0) {
      const staggerMs = (index % concurrency) * rateLimitDelay;
      if (staggerMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, staggerMs));
      }
    }

    const { filePath, relativePath } = fileInfo;

    try {
      // Update progress bar with current filename
      fileProgressBar.update(processedCount, {
        filename:
          relativePath.length > 30
            ? '...' + relativePath.slice(-27)
            : relativePath,
      });

      // Check file size for memory optimization
      const stats = statSync(filePath);
      const fileSize = stats.size;

      if (fileSize > maxFileSize) {
        console.log(
          `⚠️  Large file detected (${Math.round(
            fileSize / 1024
          )}KB), processing with memory optimization...`
        );
      }

      // Read the markdown file
      const content = readMarkdownFile(filePath);
      const parseOptions = {
        includeEmptySections: true,
        trimWhitespace: true,
      };

      const sections = parseMarkdownSections(content, parseOptions);

      // Translate sections with batching
      const translatedSections = await translateSections(sections, {
        ...options,
        batchSize,
        maxConcurrency,
      });

      // Create output path with language folder structure
      const outputPath = createLanguageFolderStructure(
        options.outputFolder,
        options.targetLanguage,
        relativePath,
        options.originalLanguageCode
      );

      // Write translated content
      const markdownContent = mergeSectionsToMarkdown(translatedSections);
      writeMarkdownFile(outputPath, markdownContent);

      processedCount++;
      fileProgressBar.update(processedCount, {
        filename:
          relativePath.length > 30
            ? '...' + relativePath.slice(-27)
            : relativePath,
      });

      return {
        filePath,
        relativePath,
        success: true,
        outputPath,
        sectionsTranslated: translatedSections.length,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Failed to translate ${relativePath}: ${errorMessage}`);

      return {
        filePath,
        relativePath,
        success: false,
        error: errorMessage,
      };
    }
  };

  // Process all files concurrently with controlled concurrency
  const fileResults = await pMap(
    files,
    (fileInfo: FileInfo, index: number) => processFile(fileInfo, index),
    { concurrency }
  );
  results.push(...fileResults);

  fileProgressBar.stop();
  console.log(
    `✅ Folder translation completed! Processed ${results.length} files.`
  );

  return results;
}

// Export cache management functions
export function getCacheStats() {
  return translationCache.getCacheStats();
}

export function clearTranslationCache() {
  translationCache.clearCache();
}
