export interface MarkdownSection {
  content: string;
  level?: number;
}

export interface ParseOptions {
  includeEmptySections?: boolean;
  trimWhitespace?: boolean;
}

export interface LanguageCodeValidation {
  isValid: boolean;
  normalized: string;
  error?: string;
}

export type LanguageCodeFormat = '2-letter' | 'locale';

export interface LanguageCodeInfo {
  code: string;
  format: LanguageCodeFormat;
  normalized: string;
}
