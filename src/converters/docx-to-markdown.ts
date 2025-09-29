import { readFileSync } from 'fs';
import mammoth from 'mammoth';
import TurndownService from 'turndown';
import { DocxConversionOptions, DocxToMarkdownResult } from '../types/docx.js';

const DEFAULT_CONVERSION_OPTIONS: DocxConversionOptions = {
  preserveFormatting: true,
  includeImages: false,
  includeTables: true,
  includeHeaders: true,
  includeFooters: true,
};

export function createTurndownService(): TurndownService {
  const turndownService = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
    linkReferenceStyle: 'full',
  });

  // Custom rules for better markdown conversion
  turndownService.addRule('preserveLineBreaks', {
    filter: 'br',
    replacement: () => '\n',
  });

  turndownService.addRule('preserveParagraphs', {
    filter: 'p',
    replacement: (content) => `${content}\n\n`,
  });

  // Enhanced image handling rule
  turndownService.addRule('images', {
    filter: 'img',
    replacement: (content, node: any) => {
      const src = node.getAttribute('src');
      const alt = node.getAttribute('alt') || '';
      const title = node.getAttribute('title') || '';

      if (src) {
        const titleAttr = title ? ` "${title}"` : '';
        return `![${alt}](${src}${titleAttr})`;
      }
      return '';
    },
  });

  return turndownService;
}

export function readDocxFile(filePath: string): Buffer {
  try {
    return readFileSync(filePath);
  } catch (error) {
    throw new Error(
      `Failed to read .docx file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function convertDocxToHtml(
  buffer: Buffer,
  options: DocxConversionOptions = DEFAULT_CONVERSION_OPTIONS
): Promise<{ value: string; messages: any[] }> {
  const mammothOptions: any = {
    convertImage: options.includeImages
      ? mammoth.images.imgElement(function (element: any) {
          return element.read('base64').then(function (imageBuffer: any) {
            const imageType = element.contentType || 'image/png';
            const base64Data = imageBuffer.toString('base64');
            return {
              src: `data:${imageType};base64,${base64Data}`,
            };
          });
        })
      : undefined,
    styleMap: [
      "p[style-name='Heading 1'] => h1:fresh",
      "p[style-name='Heading 2'] => h2:fresh",
      "p[style-name='Heading 3'] => h3:fresh",
      "p[style-name='Heading 4'] => h4:fresh",
      "p[style-name='Heading 5'] => h5:fresh",
      "p[style-name='Heading 6'] => h6:fresh",
    ],
  };

  return mammoth.convertToHtml({ buffer }, mammothOptions);
}

export function convertHtmlToMarkdown(html: string): string {
  const turndownService = createTurndownService();
  return turndownService.turndown(html);
}

export function extractMetadata(buffer: Buffer): any {
  try {
    return mammoth.extractRawText({ buffer });
  } catch (error) {
    console.warn('Failed to extract metadata from .docx file:', error);
    return null;
  }
}

export async function convertDocxToMarkdown(
  filePath: string,
  options: DocxConversionOptions = DEFAULT_CONVERSION_OPTIONS
): Promise<DocxToMarkdownResult> {
  try {
    const buffer = readDocxFile(filePath);
    const htmlResult = await convertDocxToHtml(buffer, options);
    const markdown = convertHtmlToMarkdown(htmlResult.value);

    const warnings = htmlResult.messages
      .filter((message: any) => message.type === 'warning')
      .map((message: any) => message.message);

    return {
      markdown,
      warnings,
    };
  } catch (error) {
    throw new Error(
      `Failed to convert .docx to markdown: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}
