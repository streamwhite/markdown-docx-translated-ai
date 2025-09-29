import { writeFileSync } from 'fs';
import remarkDocx from 'remark-docx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { MarkdownToDocxOptions } from '../types/docx.js';

const DEFAULT_DOCX_OPTIONS: MarkdownToDocxOptions = {
  title: 'Translated Document',
  author: 'Markdown Translator',
  creator: 'mark-json-mark',
  lastModifiedBy: 'mark-json-mark',
  created: new Date(),
  modified: new Date(),
};

export function createUnifiedProcessor(
  options: MarkdownToDocxOptions = DEFAULT_DOCX_OPTIONS
): any {
  return unified().use(remarkParse).use(remarkDocx);
}

export function convertMarkdownToDocxBuffer(
  markdown: string,
  options: MarkdownToDocxOptions = DEFAULT_DOCX_OPTIONS
): Promise<Buffer> {
  try {
    const processor = createUnifiedProcessor(options);
    return processor.process(markdown).then((result: any) => {
      // Check different possible result structures
      if (result.data && Buffer.isBuffer(result.data)) {
        return result.data as Buffer;
      }
      if (result.result && Buffer.isBuffer(result.result)) {
        return result.result as Buffer;
      }
      if (Buffer.isBuffer(result)) {
        return result as Buffer;
      }
      throw new Error(
        'Failed to generate .docx buffer from markdown - no buffer found in result'
      );
    });
  } catch (error) {
    throw new Error(
      `Failed to convert markdown to .docx: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function writeDocxFile(filePath: string, buffer: Buffer): void {
  try {
    writeFileSync(filePath, buffer);
  } catch (error) {
    throw new Error(
      `Failed to write .docx file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export async function convertMarkdownToDocx(
  markdown: string,
  outputPath: string,
  options: MarkdownToDocxOptions = DEFAULT_DOCX_OPTIONS
): Promise<void> {
  try {
    const buffer = await convertMarkdownToDocxBuffer(markdown, options);
    writeDocxFile(outputPath, buffer);
  } catch (error) {
    throw new Error(
      `Failed to convert and save markdown to .docx: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function generateDocxOptions(
  originalTitle?: string,
  targetLanguage?: string
): MarkdownToDocxOptions {
  const now = new Date();
  const title = originalTitle
    ? `${originalTitle} (${targetLanguage || 'Translated'})`
    : `Translated Document (${targetLanguage || 'Unknown Language'})`;

  return {
    ...DEFAULT_DOCX_OPTIONS,
    title,
    lastModifiedBy: 'mark-json-mark',
    modified: now,
  };
}
