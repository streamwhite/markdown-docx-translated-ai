import { readdirSync, statSync } from 'fs';
import { extname, join, relative, resolve } from 'path';
import { DocxFileInfo } from '../types/docx.js';
import { ensureDirectoryExists } from '../utils.js';

export const DOCX_EXTENSION = '.docx';
export const MARKDOWN_EXTENSION = '.md';

export function isDocxFile(filePath: string): boolean {
  return extname(filePath).toLowerCase() === DOCX_EXTENSION;
}

export function isMarkdownFile(filePath: string): boolean {
  return extname(filePath).toLowerCase() === MARKDOWN_EXTENSION;
}

export function isSupportedFile(filePath: string): boolean {
  return isDocxFile(filePath) || isMarkdownFile(filePath);
}

export function getFileType(filePath: string): 'docx' | 'md' {
  if (isDocxFile(filePath)) return 'docx';
  if (isMarkdownFile(filePath)) return 'md';
  throw new Error(`Unsupported file type: ${filePath}`);
}

export function changeFileExtension(
  filePath: string,
  newExtension: string
): string {
  const pathWithoutExt = filePath.replace(/\.[^/.]+$/, '');
  return `${pathWithoutExt}${newExtension}`;
}

export function findSupportedFiles(folderPath: string): DocxFileInfo[] {
  return findSupportedFilesRecursive(folderPath, folderPath);
}

export function findDocxFiles(folderPath: string): DocxFileInfo[] {
  return findDocxFilesRecursive(folderPath, folderPath);
}

function findSupportedFilesRecursive(
  folderPath: string,
  basePath: string
): DocxFileInfo[] {
  const files: DocxFileInfo[] = [];
  const fullPath = resolve(folderPath);

  try {
    const items = readdirSync(fullPath);

    for (const item of items) {
      const itemPath = join(fullPath, item);
      const stat = statSync(itemPath);

      if (stat.isDirectory()) {
        const subFiles = findSupportedFilesRecursive(itemPath, basePath);
        files.push(...subFiles);
      } else if (stat.isFile() && isSupportedFile(item)) {
        const relativePath = relative(basePath, itemPath);
        const fileType = getFileType(item);

        files.push({
          filePath: itemPath,
          relativePath,
          isDirectory: false,
          fileType,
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

function findDocxFilesRecursive(
  folderPath: string,
  basePath: string
): DocxFileInfo[] {
  const files: DocxFileInfo[] = [];
  const fullPath = resolve(folderPath);

  try {
    const items = readdirSync(fullPath);

    for (const item of items) {
      const itemPath = join(fullPath, item);
      const stat = statSync(itemPath);

      if (stat.isDirectory()) {
        const subFiles = findDocxFilesRecursive(itemPath, basePath);
        files.push(...subFiles);
      } else if (stat.isFile() && isDocxFile(item)) {
        const relativePath = relative(basePath, itemPath);
        const fileType = getFileType(item);

        files.push({
          filePath: itemPath,
          relativePath,
          isDirectory: false,
          fileType,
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

export function createDocxOutputPath(
  baseOutputPath: string,
  language: string,
  relativeFilePath: string,
  originalLanguageCode?: string
): string {
  const folderName = originalLanguageCode || language;
  const languageFolder = join(baseOutputPath, folderName);

  // Change extension from .docx to .docx (keep same) or .md to .docx
  const outputFileName = changeFileExtension(relativeFilePath, DOCX_EXTENSION);
  const outputPath = join(languageFolder, outputFileName);

  ensureDirectoryExists(outputPath);
  return outputPath;
}

export function getFileSizeInMB(filePath: string): number {
  try {
    const stats = statSync(filePath);
    return stats.size / (1024 * 1024);
  } catch (error) {
    throw new Error(
      `Failed to get file size for ${filePath}: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function validateDocxFile(filePath: string): void {
  if (!isDocxFile(filePath)) {
    throw new Error(`File is not a .docx file: ${filePath}`);
  }

  try {
    const stats = statSync(filePath);
    if (!stats.isFile()) {
      throw new Error(`Path is not a file: ${filePath}`);
    }
  } catch (error) {
    throw new Error(
      `Invalid .docx file: ${filePath} - ${
        error instanceof Error ? error.message : 'Unknown error'
      }`
    );
  }
}

export function getSupportedFileCounts(files: DocxFileInfo[]): {
  docxCount: number;
  markdownCount: number;
  totalCount: number;
} {
  const docxCount = files.filter((f) => f.fileType === 'docx').length;
  const markdownCount = files.filter((f) => f.fileType === 'md').length;

  return {
    docxCount,
    markdownCount,
    totalCount: files.length,
  };
}
