import {
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { writeFileSync } from 'fs';
import { MarkdownToDocxOptions } from '../types/docx.js';

const DEFAULT_DOCX_OPTIONS: MarkdownToDocxOptions = {
  title: 'Translated Document',
  author: 'Markdown Translator',
  creator: 'mark-json-mark',
  lastModifiedBy: 'mark-json-mark',
  created: new Date(),
  modified: new Date(),
};

export function parseMarkdownToDocxElements(markdown: string): any[] {
  const lines = markdown.split('\n');
  const elements: any[] = [];

  for (const line of lines) {
    const trimmedLine = line.trim();

    if (trimmedLine === '') {
      // Empty line - add paragraph break
      elements.push(new Paragraph({ children: [new TextRun({ text: '' })] }));
    } else if (trimmedLine.startsWith('# ')) {
      // H1
      elements.push(
        new Paragraph({
          text: trimmedLine.substring(2),
          heading: HeadingLevel.HEADING_1,
        })
      );
    } else if (trimmedLine.startsWith('## ')) {
      // H2
      elements.push(
        new Paragraph({
          text: trimmedLine.substring(3),
          heading: HeadingLevel.HEADING_2,
        })
      );
    } else if (trimmedLine.startsWith('### ')) {
      // H3
      elements.push(
        new Paragraph({
          text: trimmedLine.substring(4),
          heading: HeadingLevel.HEADING_3,
        })
      );
    } else if (trimmedLine.startsWith('- ') || trimmedLine.startsWith('* ')) {
      // List item
      elements.push(
        new Paragraph({
          text: trimmedLine.substring(2),
          bullet: { level: 0 },
        })
      );
    } else if (trimmedLine.startsWith('```')) {
      // Code block - skip for now, just add as regular text
      continue;
    } else if (trimmedLine.match(/^!\[.*?\]\(.*?\)/)) {
      // Image line
      const imageElement = parseImageMarkdown(trimmedLine);
      if (imageElement) {
        elements.push(imageElement);
      }
    } else {
      // Regular paragraph
      const text = parseInlineMarkdown(trimmedLine);
      elements.push(new Paragraph({ children: text }));
    }
  }

  return elements;
}

function parseImageMarkdown(markdown: string): Paragraph | null {
  // Parse markdown image syntax: ![alt](src "title")
  const imageRegex = /!\[([^\]]*)\]\(([^)]+)(?:\s+"([^"]*)")?\)/;
  const match = markdown.match(imageRegex);

  if (!match) {
    return null;
  }

  const [, alt, src, title] = match;

  try {
    // Handle data URLs (base64 images)
    if (src.startsWith('data:')) {
      const [header, data] = src.split(',');
      const mimeType = header.match(/data:([^;]+)/)?.[1] || 'image/png';
      const buffer = Buffer.from(data, 'base64');

      return new Paragraph({
        children: [
          new ImageRun({
            data: buffer,
            type: 'png',
            transformation: {
              width: 300,
              height: 200,
            },
          }),
        ],
      });
    }

    // For external URLs, we can't embed them directly
    // Return a paragraph with the image reference
    return new Paragraph({
      children: [new TextRun({ text: `[Image: ${alt || 'image'}]` })],
    });
  } catch (error) {
    console.warn(`Failed to process image: ${src}`, error);
    return new Paragraph({
      children: [
        new TextRun({ text: `[Image: ${alt || 'image'} - Error processing]` }),
      ],
    });
  }
}

function parseInlineMarkdown(text: string): TextRun[] {
  const runs: TextRun[] = [];

  // First, unescape any escaped markdown characters
  let processedText = text
    .replace(/\\\*/g, '*') // Unescape asterisks
    .replace(/\\_/g, '_') // Unescape underscores
    .replace(/\\#/g, '#') // Unescape hashes
    .replace(/\\\[/g, '[') // Unescape brackets
    .replace(/\\\]/g, ']') // Unescape brackets
    .replace(/\\\(/g, '(') // Unescape parentheses
    .replace(/\\\)/g, ')'); // Unescape parentheses

  // Parse bold and italic formatting
  const parts: Array<{ text: string; bold?: boolean; italic?: boolean }> = [];
  let remaining = processedText;
  let lastIndex = 0;

  // Find all bold and italic markers
  const boldRegex = /\*\*(.*?)\*\*/g;
  const italicRegex = /\*(.*?)\*/g;

  const matches: Array<{
    start: number;
    end: number;
    text: string;
    type: 'bold' | 'italic';
  }> = [];

  let match: RegExpExecArray | null;
  while ((match = boldRegex.exec(processedText)) !== null) {
    matches.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[1],
      type: 'bold',
    });
  }

  while ((match = italicRegex.exec(processedText)) !== null) {
    // Avoid conflicts with bold markers
    if (!matches.some((m) => m.start <= match!.index && match!.index < m.end)) {
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[1],
        type: 'italic',
      });
    }
  }

  // Sort matches by start position
  matches.sort((a, b) => a.start - b.start);

  // Build text runs
  let currentIndex = 0;
  for (const match of matches) {
    // Add text before the match
    if (match.start > currentIndex) {
      const beforeText = processedText.substring(currentIndex, match.start);
      if (beforeText) {
        parts.push({ text: beforeText });
      }
    }

    // Add the formatted text
    parts.push({
      text: match.text,
      bold: match.type === 'bold',
      italic: match.type === 'italic',
    });

    currentIndex = match.end;
  }

  // Add remaining text
  if (currentIndex < processedText.length) {
    const remainingText = processedText.substring(currentIndex);
    if (remainingText) {
      parts.push({ text: remainingText });
    }
  }

  // If no formatting was found, add the entire text
  if (parts.length === 0) {
    parts.push({ text: processedText });
  }

  // Convert to TextRun objects
  for (const part of parts) {
    runs.push(
      new TextRun({
        text: part.text,
        bold: part.bold,
        italics: part.italic,
      })
    );
  }

  return runs;
}

export async function convertMarkdownToDocxBuffer(
  markdown: string,
  options: MarkdownToDocxOptions = DEFAULT_DOCX_OPTIONS
): Promise<Buffer> {
  try {
    const elements = parseMarkdownToDocxElements(markdown);

    const doc = new Document({
      creator: options.creator,
      title: options.title,
      sections: [
        {
          properties: {},
          children: elements,
        },
      ],
    });

    return await Packer.toBuffer(doc);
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
