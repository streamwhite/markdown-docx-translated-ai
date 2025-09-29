import { ParseOptions } from './types.js';

export const HEADING_REGEX = /^(#{1,6})\s+(.+)$/gm;
export const DEFAULT_OPTIONS: ParseOptions = {
  includeEmptySections: true,
  trimWhitespace: true,
};
