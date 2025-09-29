export interface DocxConversionOptions {
  preserveFormatting?: boolean;
  includeImages?: boolean;
  includeTables?: boolean;
  includeHeaders?: boolean;
  includeFooters?: boolean;
}

export interface DocxToMarkdownResult {
  markdown: string;
  warnings: string[];
  metadata?: {
    title?: string;
    author?: string;
    created?: Date;
    modified?: Date;
  };
}

export interface MarkdownToDocxOptions {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string[];
  creator?: string;
  lastModifiedBy?: string;
  created?: Date;
  modified?: Date;
}

export interface DocxFileInfo {
  filePath: string;
  relativePath: string;
  isDirectory: boolean;
  fileType: 'docx' | 'md';
}

export interface DocxTranslationResult {
  filePath: string;
  relativePath: string;
  success: boolean;
  error?: string;
  outputPath?: string;
  sectionsTranslated?: number;
  fileType: 'docx' | 'md';
  conversionWarnings?: string[];
}

export interface DocxTranslationOptions {
  targetLanguage: string;
  sourceLanguage?: string;
  model?: string;
  batchSize?: number;
  maxConcurrency?: number;
  rateLimitDelay?: number;
  maxRetries?: number;
  retryDelay?: number;
  outputFolder: string;
  concurrency?: number;
  maxFileSize?: number;
  originalLanguageCode?: string;
  docxOptions?: DocxConversionOptions;
}
