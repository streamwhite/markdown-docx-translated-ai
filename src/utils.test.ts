import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatSectionsOutput,
  readMarkdownFile,
  writeJsonFile,
} from './utils.js';

// Mock fs module
vi.mock('fs', () => ({
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  mkdirSync: vi.fn(),
}));

describe('Utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('readMarkdownFile', () => {
    it('should read file successfully', () => {
      const mockContent = '# Test\nContent here.';
      vi.mocked(readFileSync).mockReturnValue(mockContent);

      const result = readMarkdownFile('test.md');

      expect(result).toBe(mockContent);
      expect(readFileSync).toHaveBeenCalledWith(
        expect.stringContaining('test.md'),
        'utf-8'
      );
    });

    it('should throw error when file read fails', () => {
      const error = new Error('File not found');
      vi.mocked(readFileSync).mockImplementation(() => {
        throw error;
      });

      expect(() => readMarkdownFile('nonexistent.md')).toThrow(
        'Failed to read file nonexistent.md: File not found'
      );
    });
  });

  describe('writeJsonFile', () => {
    it('should write JSON file successfully', () => {
      const testData = { sections: [], metadata: {} };

      // Mock mkdirSync to not throw
      vi.mocked(mkdirSync).mockImplementation(() => {});

      writeJsonFile('output.json', testData);

      expect(mkdirSync).toHaveBeenCalled();
      expect(writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining('output.json'),
        JSON.stringify(testData, null, 2),
        'utf-8'
      );
    });

    it('should throw error when file write fails', () => {
      const error = new Error('Permission denied');

      // Mock mkdirSync to not throw
      vi.mocked(mkdirSync).mockImplementation(() => {});
      vi.mocked(writeFileSync).mockImplementation(() => {
        throw error;
      });

      expect(() => writeJsonFile('output.json', {})).toThrow(
        'Failed to write file output.json: Permission denied'
      );
    });
  });

  describe('formatSectionsOutput', () => {
    it('should format sections correctly', () => {
      const sections = [
        {
          content: '# First Section\nFirst section content',
          level: 1,
        },
        {
          content: '## Second Section\nSecond section content',
          level: 2,
        },
        {
          content: 'Third section without heading',
          level: undefined,
        },
      ];

      const result = formatSectionsOutput(sections);

      expect(result).toContain('Section 1:');
      expect(result).toContain('# First Section');
      expect(result).toContain('First section content');
      expect(result).toContain('Section 2:');
      expect(result).toContain('## Second Section');
      expect(result).toContain('Second section content');
      expect(result).toContain('Section 3:');
      expect(result).toContain('Third section without heading');
      expect(result).toContain('---');
    });

    it('should handle empty sections array', () => {
      const result = formatSectionsOutput([]);
      expect(result).toBe('');
    });
  });
});
