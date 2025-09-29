import { Command } from 'commander';
import { config } from 'dotenv';
import pMap from 'p-map';
import {
  clearTranslationCache,
  FolderTranslationOptions,
  getCacheStats,
  translateFolder,
} from './translator.js';
import { translateDocxFolder } from './translators/docx-translator.js';
import {
  findMarkdownFiles,
  getLanguageCodeInfo,
  normalizeLanguageCode,
  readLanguageFile,
} from './utils.js';
import { findDocxFiles, getSupportedFileCounts } from './utils/docx.js';

// Load environment variables from .env file
config();

const program = new Command();

program
  .name('mdta')
  .description('Translate markdown and .docx files using AI')
  .version('1.2.0');

program
  .command('translate-md')
  .description('Translate all markdown files in a folder recursively')
  .argument('<input-folder>', 'Input folder path containing markdown files')
  .option(
    '-o, --output <path>',
    'Output folder path (default: "translated")',
    'translated'
  )
  .option(
    '-t, --target <language>',
    'Target language file path (e.g., "languages.txt") or single language string (supports 2-letter codes like "en" and locale formats like "en-US")',
    'Spanish'
  )
  .option('-s, --source <language>', 'Source language (default: auto)', 'auto')
  .option('-m, --model <model>', 'OpenAI model to use', 'openai/gpt-4o-mini')
  .option(
    '-c, --concurrency <number>',
    'Number of concurrent file translations',
    '3'
  )
  .option(
    '-L, --language-concurrency <number>',
    'Number of languages to translate concurrently',
    '1'
  )
  .action(async (inputFolder: string, options: any) => {
    try {
      // Check for API key before starting translation
      const apiKey =
        process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
      if (!apiKey || apiKey === '<OPENROUTER_API_KEY>') {
        console.error('❌ API key not found!');
        console.error('Please set your API key:');
        console.error('  export OPENROUTER_API_KEY="your-api-key-here"');
        console.error('  or');
        console.error('  export OPENAI_API_KEY="your-api-key-here"');
        process.exit(1);
      }

      // Find all markdown files in the folder
      console.log(`🔍 Scanning folder: ${inputFolder}`);
      const files = findMarkdownFiles(inputFolder);

      if (files.length === 0) {
        console.log('❌ No markdown files found in the specified folder');
        process.exit(1);
      }

      console.log(`📁 Found ${files.length} markdown files:`);
      files.forEach((file, index) => {
        console.log(`   ${index + 1}. ${file.relativePath}`);
      });

      // Determine target languages
      let targetLanguages: string[];

      // Check if target is a file path (contains .txt or .json)
      if (options.target.includes('.txt') || options.target.includes('.json')) {
        try {
          targetLanguages = readLanguageFile(options.target);
          console.log(
            `\n📁 Found ${
              targetLanguages.length
            } languages in file: ${targetLanguages.join(', ')}`
          );
        } catch (error) {
          console.error(
            `❌ Failed to read language file: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
          process.exit(1);
        }
      } else {
        // Single language string - validate the language code
        try {
          const languageInfo = getLanguageCodeInfo(options.target);
          const descriptiveName = normalizeLanguageCode(options.target);
          // Use original code for folder naming, descriptive name for translation
          targetLanguages = [options.target];
          console.log(
            `\n🌐 Single target language: ${languageInfo.code} (${languageInfo.format}) → ${descriptiveName}`
          );
        } catch (error) {
          console.error(
            `❌ Invalid language code: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
          process.exit(1);
        }
      }

      const concurrency = parseInt(options.concurrency) || 3;
      const batchSize = parseInt(options.batchSize) || 5;
      const maxConcurrency = parseInt(options.maxConcurrency) || 5;
      const rateLimitDelay = parseInt(options.rateLimitDelay) || 1000;
      const maxRetries = parseInt(options.maxRetries) || 3;
      const retryDelay = parseInt(options.retryDelay) || 1000;
      const languageConcurrency = parseInt(options.languageConcurrency) || 1;

      console.log(`⚡ Using ${concurrency} concurrent file translations`);
      if (targetLanguages.length > 1) {
        console.log(
          `🌐 Language concurrency: ${languageConcurrency} (of ${targetLanguages.length} languages)`
        );
      }

      // Process each target language (with controlled concurrency)
      const languageResults = await pMap(
        targetLanguages,
        async (targetLanguage) => {
          // Get descriptive name for translation
          const descriptiveName = normalizeLanguageCode(targetLanguage);

          console.log(
            `\n🔄 Translating ${files.length} files to ${descriptiveName}...`
          );

          const folderTranslationOptions: FolderTranslationOptions = {
            targetLanguage: descriptiveName, // Use descriptive name for translation
            sourceLanguage: options.source,
            model: options.model,
            outputFolder: options.output,
            concurrency,
            batchSize,
            maxConcurrency,
            rateLimitDelay,
            maxRetries,
            retryDelay,
            // Pass original language code for folder naming
            originalLanguageCode: targetLanguage,
          };

          const results = await translateFolder(
            files,
            folderTranslationOptions
          );

          // Display results summary
          const successful = results.filter((r) => r.success);
          const failed = results.filter((r) => !r.success);

          console.log(
            `\n📊 Translation Summary for ${descriptiveName} (${targetLanguage}):`
          );
          console.log(
            `   ✅ Successful: ${successful.length}/${results.length}`
          );
          console.log(`   ❌ Failed: ${failed.length}/${results.length}`);

          if (successful.length > 0) {
            const totalSections = successful.reduce(
              (sum, r) => sum + (r.sectionsTranslated || 0),
              0
            );
            console.log(`   📄 Total sections translated: ${totalSections}`);
          }

          if (failed.length > 0) {
            console.log(`\n❌ Failed files:`);
            failed.forEach((result) => {
              console.log(`   - ${result.relativePath}: ${result.error}`);
            });
          }

          console.log(
            `\n📁 Output folder: ${options.output}/${targetLanguage}/`
          );
        },
        { concurrency: languageConcurrency }
      );

      if (targetLanguages.length > 1) {
        console.log(
          `\n🎉 Mass folder translation completed! Generated translations for ${targetLanguages.length} languages.`
        );
      } else {
        console.log(`\n🎉 Folder translation completed!`);
      }
    } catch (error) {
      console.error(
        'Error:',
        error instanceof Error ? error.message : 'Unknown error'
      );
      process.exit(1);
    }
  });

program
  .command('translate-docx')
  .description(
    'Translate .docx files to .docx format using AI (excludes .md files)'
  )
  .argument('<input-folder>', 'Input folder path containing .docx files')
  .option(
    '-o, --output <path>',
    'Output folder path (default: "translated-docx")',
    'translated-docx'
  )
  .option(
    '-t, --target <language>',
    'Target language file path (e.g., "languages.txt") or single language string (supports 2-letter codes like "en" and locale formats like "en-US")',
    'Spanish'
  )
  .option('-s, --source <language>', 'Source language (default: auto)', 'auto')
  .option('-m, --model <model>', 'OpenAI model to use', 'openai/gpt-4o-mini')
  .option(
    '-c, --concurrency <number>',
    'Number of concurrent file translations',
    '3'
  )
  .option(
    '-L, --language-concurrency <number>',
    'Number of languages to translate concurrently',
    '1'
  )
  .option(
    '--preserve-formatting',
    'Preserve original formatting in .docx files',
    true
  )
  .option(
    '--include-images',
    'Include images in .docx conversion (experimental)',
    false
  )
  .action(async (inputFolder: string, options: any) => {
    try {
      // Check for API key before starting translation
      const apiKey =
        process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY;
      if (!apiKey || apiKey === '<OPENROUTER_API_KEY>') {
        console.error('❌ API key not found!');
        console.error('Please set your API key:');
        console.error('  export OPENROUTER_API_KEY="your-api-key-here"');
        console.error('  or');
        console.error('  export OPENAI_API_KEY="your-api-key-here"');
        process.exit(1);
      }

      // Find all .docx files in the folder
      console.log(`🔍 Scanning folder: ${inputFolder}`);
      const files = findDocxFiles(inputFolder);

      if (files.length === 0) {
        console.log('❌ No .docx files found in the specified folder');
        process.exit(1);
      }

      const fileCounts = getSupportedFileCounts(files);
      console.log(`📁 Found ${files.length} .docx files:`);
      console.log(`   📄 .docx files: ${fileCounts.docxCount}`);

      files.forEach((file, index) => {
        console.log(`   ${index + 1}. ${file.relativePath}`);
      });

      // Determine target languages
      let targetLanguages: string[];

      // Check if target is a file path (contains .txt or .json)
      if (options.target.includes('.txt') || options.target.includes('.json')) {
        try {
          targetLanguages = readLanguageFile(options.target);
          console.log(
            `\n📁 Found ${
              targetLanguages.length
            } languages in file: ${targetLanguages.join(', ')}`
          );
        } catch (error) {
          console.error(
            `❌ Failed to read language file: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
          process.exit(1);
        }
      } else {
        // Single language string - validate the language code
        try {
          const languageInfo = getLanguageCodeInfo(options.target);
          const descriptiveName = normalizeLanguageCode(options.target);
          // Use original code for folder naming, descriptive name for translation
          targetLanguages = [options.target];
          console.log(
            `\n🌐 Single target language: ${languageInfo.code} (${languageInfo.format}) → ${descriptiveName}`
          );
        } catch (error) {
          console.error(
            `❌ Invalid language code: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
          process.exit(1);
        }
      }

      const concurrency = parseInt(options.concurrency) || 3;
      const batchSize = parseInt(options.batchSize) || 5;
      const maxConcurrency = parseInt(options.maxConcurrency) || 5;
      const rateLimitDelay = parseInt(options.rateLimitDelay) || 1000;
      const maxRetries = parseInt(options.maxRetries) || 3;
      const retryDelay = parseInt(options.retryDelay) || 1000;
      const languageConcurrency = parseInt(options.languageConcurrency) || 1;

      console.log(`⚡ Using ${concurrency} concurrent file translations`);
      if (targetLanguages.length > 1) {
        console.log(
          `🌐 Language concurrency: ${languageConcurrency} (of ${targetLanguages.length} languages)`
        );
      }

      // Process each target language (with controlled concurrency)
      const languageResults = await pMap(
        targetLanguages,
        async (targetLanguage) => {
          // Get descriptive name for translation
          const descriptiveName = normalizeLanguageCode(targetLanguage);

          console.log(
            `\n🔄 Translating ${files.length} files to ${descriptiveName}...`
          );

          const docxTranslationOptions = {
            targetLanguage: descriptiveName, // Use descriptive name for translation
            sourceLanguage: options.source,
            model: options.model,
            outputFolder: options.output,
            concurrency,
            batchSize,
            maxConcurrency,
            rateLimitDelay,
            maxRetries,
            retryDelay,
            // Pass original language code for folder naming
            originalLanguageCode: targetLanguage,
            docxOptions: {
              preserveFormatting: options.preserveFormatting !== false,
              includeImages: options.includeImages === true,
              includeTables: true,
              includeHeaders: true,
              includeFooters: true,
            },
          };

          const results = await translateDocxFolder(
            files,
            docxTranslationOptions
          );

          // Display results summary
          const successful = results.filter((r) => r.success);
          const failed = results.filter((r) => !r.success);

          console.log(
            `\n📊 Translation Summary for ${descriptiveName} (${targetLanguage}):`
          );
          console.log(
            `   ✅ Successful: ${successful.length}/${results.length}`
          );
          console.log(`   ❌ Failed: ${failed.length}/${results.length}`);

          if (successful.length > 0) {
            const totalSections = successful.reduce(
              (sum, r) => sum + (r.sectionsTranslated || 0),
              0
            );
            console.log(`   📄 Total sections translated: ${totalSections}`);

            // Show conversion warnings if any
            const filesWithWarnings = successful.filter(
              (r) => r.conversionWarnings && r.conversionWarnings.length > 0
            );
            if (filesWithWarnings.length > 0) {
              console.log(
                `   ⚠️  Files with conversion warnings: ${filesWithWarnings.length}`
              );
            }
          }

          if (failed.length > 0) {
            console.log(`\n❌ Failed files:`);
            failed.forEach((result) => {
              console.log(`   - ${result.relativePath}: ${result.error}`);
            });
          }

          console.log(
            `\n📁 Output folder: ${options.output}/${targetLanguage}/`
          );
        },
        { concurrency: languageConcurrency }
      );

      if (targetLanguages.length > 1) {
        console.log(
          `\n🎉 Mass .docx translation completed! Generated translations for ${targetLanguages.length} languages.`
        );
      } else {
        console.log(`\n🎉 .docx translation completed!`);
      }
    } catch (error) {
      console.error(
        'Error:',
        error instanceof Error ? error.message : 'Unknown error'
      );
      process.exit(1);
    }
  });

program
  .command('cache')
  .description('Manage translation cache')
  .option('--clear', 'Clear all cached translations')
  .option('--stats', 'Show cache statistics')
  .action(async (options) => {
    try {
      if (options.clear) {
        clearTranslationCache();
        console.log('✅ Cache cleared');
      }

      if (options.stats) {
        const stats = getCacheStats();
        console.log(`📊 Cache Statistics:`);
        console.log(`   Total entries: ${stats.totalEntries}`);
        console.log(`   Cache size: ${stats.cacheSize}`);
      }

      if (!options.clear && !options.stats) {
        console.log(
          'Use --stats to view cache statistics or --clear to clear cache'
        );
      }
    } catch (error) {
      console.error('Cache operation failed:', error);
      process.exit(1);
    }
  });

export { program };
