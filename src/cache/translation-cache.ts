import { createHash } from 'crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'fs';
import { join } from 'path';

interface CachedTranslation {
  originalContent: string;
  translatedContent: string;
  targetLanguage: string;
  sourceLanguage: string;
  model: string;
  hash: string;
}

export class TranslationCache {
  private cacheDir: string;
  private cacheFile: string;

  constructor(cacheDir: string = '.translation-cache') {
    this.cacheDir = cacheDir;
    this.cacheFile = join(cacheDir, 'translations.json');
    this.ensureCacheDir();
  }

  private ensureCacheDir(): void {
    if (!existsSync(this.cacheDir)) {
      mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  private generateHash(
    content: string,
    targetLanguage: string,
    sourceLanguage: string,
    model: string
  ): string {
    return createHash('sha256')
      .update(`${content}|${targetLanguage}|${sourceLanguage}|${model}`)
      .digest('hex');
  }

  private loadCache(): Map<string, CachedTranslation> {
    if (!existsSync(this.cacheFile)) {
      return new Map();
    }

    try {
      const data = readFileSync(this.cacheFile, 'utf-8');
      const cache = JSON.parse(data);
      return new Map(Object.entries(cache));
    } catch (error) {
      console.warn('Failed to load translation cache:', error);
      return new Map();
    }
  }

  private saveCache(cache: Map<string, CachedTranslation>): void {
    try {
      const data = Object.fromEntries(cache);
      writeFileSync(this.cacheFile, JSON.stringify(data, null, 2));
    } catch (error) {
      console.warn('Failed to save translation cache:', error);
    }
  }

  getCachedTranslation(
    content: string,
    targetLanguage: string,
    sourceLanguage: string = 'auto',
    model: string = 'openai/gpt-4o-mini'
  ): string | null {
    const hash = this.generateHash(
      content,
      targetLanguage,
      sourceLanguage,
      model
    );
    const cache = this.loadCache();
    const cached = cache.get(hash);

    if (cached) {
      console.log(`📋 Cache hit for content hash: ${hash.substring(0, 8)}...`);
      return cached.translatedContent;
    }

    return null;
  }

  setCachedTranslation(
    content: string,
    translatedContent: string,
    targetLanguage: string,
    sourceLanguage: string = 'auto',
    model: string = 'openai/gpt-4o-mini'
  ): void {
    const hash = this.generateHash(
      content,
      targetLanguage,
      sourceLanguage,
      model
    );
    const cache = this.loadCache();

    cache.set(hash, {
      originalContent: content,
      translatedContent,
      targetLanguage,
      sourceLanguage,
      model,
      hash,
    });

    this.saveCache(cache);
    console.log(
      `💾 Cached translation for content hash: ${hash.substring(0, 8)}...`
    );
  }

  clearCache(): void {
    if (existsSync(this.cacheFile)) {
      writeFileSync(this.cacheFile, '{}');
    }
  }

  getCacheStats(): { totalEntries: number; cacheSize: string } {
    const cache = this.loadCache();
    let cacheSize = '0 KB';

    if (existsSync(this.cacheFile)) {
      const stats = statSync(this.cacheFile);
      cacheSize = `${(stats.size / 1024).toFixed(2)} KB`;
    }

    return {
      totalEntries: cache.size,
      cacheSize,
    };
  }
}
