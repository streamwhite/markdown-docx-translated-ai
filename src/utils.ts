import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'fs';
import { dirname, extname, join, relative, resolve } from 'path';
import {
  LanguageCodeFormat,
  LanguageCodeInfo,
  LanguageCodeValidation,
} from './types.js';

export function readMarkdownFile(filePath: string): string {
  try {
    const fullPath = resolve(filePath);
    return readFileSync(fullPath, 'utf-8');
  } catch (error) {
    throw new Error(
      `Failed to read file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function writeJsonFile(filePath: string, data: any): void {
  try {
    ensureDirectoryExists(filePath);
    const fullPath = resolve(filePath);
    writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    throw new Error(
      `Failed to write file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function formatSectionsOutput(sections: any[]): string {
  return sections
    .map((section, index) => {
      return `Section ${index + 1}:\n${section.content}\n---`;
    })
    .join('\n\n');
}

export function readJsonFile(filePath: string): any {
  try {
    const fullPath = resolve(filePath);
    const content = readFileSync(fullPath, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    throw new Error(
      `Failed to read JSON file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function writeMarkdownFile(filePath: string, content: string): void {
  try {
    ensureDirectoryExists(filePath);
    const fullPath = resolve(filePath);
    writeFileSync(fullPath, content, 'utf-8');
  } catch (error) {
    throw new Error(
      `Failed to write markdown file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function mergeSectionsToMarkdown(
  sections: Array<{ content: string; level?: number }>
): string {
  return sections.map((section) => section.content).join('\n\n');
}

// Language code validation and normalization
export function validateLanguageCode(code: string): LanguageCodeValidation {
  const trimmed = code.trim();

  // Check if it's a 2-letter code (ISO 639-1)
  if (trimmed.length === 2) {
    const twoLetterPattern = /^[a-z]{2}$/i;
    if (twoLetterPattern.test(trimmed)) {
      return { isValid: true, normalized: trimmed.toLowerCase() };
    }
  }

  // Check if it's a locale format (e.g., en-US, es-ES, fr-FR)
  if (trimmed.length === 5 && trimmed.includes('-')) {
    const localePattern = /^[a-z]{2}-[a-z]{2}$/i;
    if (localePattern.test(trimmed)) {
      return { isValid: true, normalized: trimmed.toLowerCase() };
    }
  }

  return {
    isValid: false,
    normalized: trimmed.toLowerCase(),
    error: `Invalid language code format: "${code}". Expected 2-letter (ISO 639-1) or locale format (e.g., en-US).`,
  };
}

// Language code to descriptive name mappings for translation
const LANGUAGE_DESCRIPTIVE_MAP: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  nl: 'Dutch',
  tr: 'Turkish',
  pl: 'Polish',
  cs: 'Czech',
  fi: 'Finnish',
  sv: 'Swedish',
  no: 'Norwegian',
  da: 'Danish',
  el: 'Greek',
  uk: 'Ukrainian',
  ms: 'Malay',
  ar: 'Arabic',
  ko: 'Korean',
  ja: 'Japanese',
  lt: 'Lithuanian',
  ro: 'Romanian',
  sr: 'Serbian',
  sk: 'Slovak',
  hr: 'Croatian',
  sl: 'Slovenian',
  lv: 'Latvian',
  et: 'Estonian',
  is: 'Icelandic',
  he: 'Hebrew',
  zh: 'Chinese',
  ru: 'Russian',
  hi: 'Hindi',
  th: 'Thai',
  vi: 'Vietnamese',
  id: 'Indonesian',
  tl: 'Filipino',
  sw: 'Swahili',
  af: 'Afrikaans',
  sq: 'Albanian',
  am: 'Amharic',
  az: 'Azerbaijani',
  be: 'Belarusian',
  bn: 'Bengali',
  bs: 'Bosnian',
  bg: 'Bulgarian',
  ca: 'Catalan',
  co: 'Corsican',
  cy: 'Welsh',
  eo: 'Esperanto',
  eu: 'Basque',
  fa: 'Persian',
  gl: 'Galician',
  gu: 'Gujarati',
  ha: 'Hausa',
  haw: 'Hawaiian',
  iw: 'Hebrew',
  ka: 'Georgian',
  kk: 'Kazakh',
  km: 'Khmer',
  kn: 'Kannada',
  ky: 'Kyrgyz',
  lo: 'Lao',
  lb: 'Luxembourgish',
  mk: 'Macedonian',
  ml: 'Malayalam',
  mn: 'Mongolian',
  mr: 'Marathi',
  my: 'Burmese',
  ne: 'Nepali',
  pa: 'Punjabi',
  ps: 'Pashto',
  si: 'Sinhala',
  so: 'Somali',
  su: 'Sundanese',
  ta: 'Tamil',
  te: 'Telugu',
  tg: 'Tajik',
  ur: 'Urdu',
  uz: 'Uzbek',
  yi: 'Yiddish',
  yo: 'Yoruba',
  zu: 'Zulu',
};

// Locale-specific descriptive names
const LOCALE_DESCRIPTIVE_MAP: Record<string, string> = {
  'en-us': 'American English',
  'en-gb': 'British English',
  'en-ca': 'Canadian English',
  'en-au': 'Australian English',
  'es-es': 'European Spanish',
  'es-mx': 'Mexican Spanish',
  'es-ar': 'Argentine Spanish',
  'fr-fr': 'European French',
  'fr-ca': 'Canadian French',
  'de-de': 'German',
  'de-at': 'Austrian German',
  'de-ch': 'Swiss German',
  'pt-pt': 'European Portuguese',
  'pt-br': 'Brazilian Portuguese',
  'zh-cn': 'Simplified Chinese',
  'zh-tw': 'Traditional Chinese',
  'zh-hk': 'Hong Kong Chinese',
  'ja-jp': 'Japanese',
  'ko-kr': 'Korean',
  'ru-ru': 'Russian',
  'ar-sa': 'Saudi Arabic',
  'ar-eg': 'Egyptian Arabic',
  'hi-in': 'Indian Hindi',
  'th-th': 'Thai',
  'vi-vn': 'Vietnamese',
  'id-id': 'Indonesian',
  'ms-my': 'Malaysian Malay',
  'tr-tr': 'Turkish',
  'pl-pl': 'Polish',
  'cs-cz': 'Czech',
  'sk-sk': 'Slovak',
  'hu-hu': 'Hungarian',
  'ro-ro': 'Romanian',
  'bg-bg': 'Bulgarian',
  'hr-hr': 'Croatian',
  'sr-rs': 'Serbian',
  'sl-si': 'Slovenian',
  'et-ee': 'Estonian',
  'lv-lv': 'Latvian',
  'lt-lt': 'Lithuanian',
  'fi-fi': 'Finnish',
  'sv-se': 'Swedish',
  'no-no': 'Norwegian',
  'da-dk': 'Danish',
  'is-is': 'Icelandic',
  'el-gr': 'Greek',
  'he-il': 'Hebrew',
  'uk-ua': 'Ukrainian',
  'be-by': 'Belarusian',
  'ka-ge': 'Georgian',
  'hy-am': 'Armenian',
  'az-az': 'Azerbaijani',
  'kk-kz': 'Kazakh',
  'ky-kg': 'Kyrgyz',
  'uz-uz': 'Uzbek',
  'tg-tj': 'Tajik',
  'mn-mn': 'Mongolian',
  'ko-kp': 'North Korean',
  'zh-sg': 'Singapore Chinese',
  'km-kh': 'Khmer',
  'lo-la': 'Lao',
  'my-mm': 'Burmese',
  'si-lk': 'Sinhala',
  'ta-in': 'Indian Tamil',
  'te-in': 'Indian Telugu',
  'kn-in': 'Indian Kannada',
  'ml-in': 'Indian Malayalam',
  'gu-in': 'Indian Gujarati',
  'pa-in': 'Indian Punjabi',
  'bn-bd': 'Bangladeshi Bengali',
  'bn-in': 'Indian Bengali',
  'ur-pk': 'Pakistani Urdu',
  'ur-in': 'Indian Urdu',
  'ne-np': 'Nepali',
  'dz-bt': 'Dzongkha',
  'bo-cn': 'Tibetan',
  'ti-et': 'Tigrinya',
  'am-et': 'Ethiopian Amharic',
  'sw-ke': 'Kenyan Swahili',
  'sw-tz': 'Tanzanian Swahili',
  'so-so': 'Somali',
  'om-et': 'Oromo',
  'ha-ng': 'Nigerian Hausa',
  'yo-ng': 'Nigerian Yoruba',
  'ig-ng': 'Nigerian Igbo',
  'zu-za': 'South African Zulu',
  'af-za': 'South African Afrikaans',
  'xh-za': 'South African Xhosa',
  'st-za': 'South African Sotho',
  'tn-za': 'South African Tswana',
  'ss-za': 'South African Swati',
  'nr-za': 'South African Ndebele',
  've-za': 'South African Venda',
  'ts-za': 'South African Tsonga',
};

export function getLanguageCodeInfo(code: string): LanguageCodeInfo {
  const validation = validateLanguageCode(code);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const normalized = validation.normalized;
  let format: LanguageCodeFormat;

  if (normalized.includes('-')) {
    format = 'locale';
  } else {
    format = '2-letter';
  }

  return {
    code: code.trim(),
    format,
    normalized,
  };
}

export function normalizeLanguageCode(code: string): string {
  const validation = validateLanguageCode(code);
  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const normalized = validation.normalized;

  // If it's a locale format (e.g., en-US), check for specific locale mapping first
  if (normalized.includes('-')) {
    const localeMapping = LOCALE_DESCRIPTIVE_MAP[normalized];
    if (localeMapping) {
      return localeMapping;
    }

    // Fall back to language part mapping
    const languagePart = normalized.split('-')[0];
    const languageMapping = LANGUAGE_DESCRIPTIVE_MAP[languagePart];
    if (languageMapping) {
      return languageMapping;
    }
    return languagePart;
  }

  // If it's a 2-letter code, convert to descriptive name
  if (normalized.length === 2) {
    const mapped = LANGUAGE_DESCRIPTIVE_MAP[normalized];
    if (mapped) {
      return mapped;
    }
  }

  return normalized;
}

export function readLanguageFile(filePath: string): string[] {
  try {
    const fullPath = resolve(filePath);
    const content = readFileSync(fullPath, 'utf-8');

    // Parse the file content, filtering out comments and empty lines
    const rawLanguages = content
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .filter((line) => line.length > 0);

    if (rawLanguages.length === 0) {
      throw new Error('No valid languages found in the file');
    }

    // Validate and normalize each language code
    const languages: string[] = [];
    const errors: string[] = [];

    for (const lang of rawLanguages) {
      try {
        // Validate the language code but keep the original format
        const validation = validateLanguageCode(lang);
        if (validation.isValid) {
          languages.push(lang); // Keep original code, don't normalize to descriptive name
        } else {
          errors.push(`${lang}: ${validation.error}`);
        }
      } catch (error) {
        errors.push(
          `${lang}: ${error instanceof Error ? error.message : 'Unknown error'}`
        );
      }
    }

    if (languages.length === 0) {
      throw new Error(
        `No valid language codes found. Errors:\n${errors.join('\n')}`
      );
    }

    if (errors.length > 0) {
      console.warn(
        `⚠️  Some language codes were invalid and skipped:\n${errors.join(
          '\n'
        )}`
      );
    }

    return languages;
  } catch (error) {
    throw new Error(
      `Failed to read language file ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function ensureDirectoryExists(filePath: string): void {
  const fullPath = resolve(filePath);
  const dir = dirname(fullPath);

  try {
    mkdirSync(dir, { recursive: true });
  } catch (error) {
    // Ignore error if directory already exists
    if (error instanceof Error && !error.message.includes('EEXIST')) {
      throw new Error(
        `Failed to create directory ${dir}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`
      );
    }
  }
}

export interface FileInfo {
  filePath: string;
  relativePath: string;
  isDirectory: boolean;
}

export function findMarkdownFiles(folderPath: string): FileInfo[] {
  return findMarkdownFilesRecursive(folderPath, folderPath);
}

export function findSupportedFiles(folderPath: string): FileInfo[] {
  return findSupportedFilesRecursive(folderPath, folderPath);
}

function findMarkdownFilesRecursive(
  folderPath: string,
  basePath: string
): FileInfo[] {
  const files: FileInfo[] = [];
  const fullPath = resolve(folderPath);

  try {
    const items = readdirSync(fullPath);

    for (const item of items) {
      const itemPath = join(fullPath, item);
      const stat = statSync(itemPath);

      if (stat.isDirectory()) {
        // Recursively find files in subdirectories
        const subFiles = findMarkdownFilesRecursive(itemPath, basePath);
        files.push(...subFiles);
      } else if (stat.isFile() && extname(item).toLowerCase() === '.md') {
        // Found a markdown file
        const relativePath = relative(basePath, itemPath);
        files.push({
          filePath: itemPath,
          relativePath,
          isDirectory: false,
        });
      }
    }
  } catch (error) {
    throw new Error(
      `Failed to read directory ${folderPath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }

  return files;
}

function findSupportedFilesRecursive(
  folderPath: string,
  basePath: string
): FileInfo[] {
  const files: FileInfo[] = [];
  const fullPath = resolve(folderPath);

  try {
    const items = readdirSync(fullPath);

    for (const item of items) {
      const itemPath = join(fullPath, item);
      const stat = statSync(itemPath);

      if (stat.isDirectory()) {
        // Recursively find files in subdirectories
        const subFiles = findSupportedFilesRecursive(itemPath, basePath);
        files.push(...subFiles);
      } else if (stat.isFile()) {
        const ext = extname(item).toLowerCase();
        if (ext === '.md' || ext === '.docx') {
          // Found a supported file
          const relativePath = relative(basePath, itemPath);
          files.push({
            filePath: itemPath,
            relativePath,
            isDirectory: false,
          });
        }
      }
    }
  } catch (error) {
    throw new Error(
      `Failed to read directory ${folderPath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }

  return files;
}

export function createLanguageFolderStructure(
  baseOutputPath: string,
  language: string,
  relativeFilePath: string,
  originalLanguageCode?: string
): string {
  // Create language-specific folder structure
  // Use original language code for folder naming if provided, otherwise use the language parameter
  const folderName = originalLanguageCode || language;
  const languageFolder = join(baseOutputPath, folderName);
  const outputPath = join(languageFolder, relativeFilePath);

  // Ensure the directory exists
  ensureDirectoryExists(outputPath);

  return outputPath;
}
