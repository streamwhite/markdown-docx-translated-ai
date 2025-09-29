import { describe, expect, it } from 'vitest';
import { parseMarkdownSections } from './parser.js';
import { ParseOptions } from './types.js';

describe('Markdown Parser', () => {
  const simpleMarkdown = `# Title 1
This is the first section content.

## Subtitle
This is content under subtitle.

# Title 2
This is the second section.`;

  const complexMarkdown = `# Main Title
This is the main content.

## Section A
Content for section A.

### Subsection A1
Content for subsection A1.

#### Sub-subsection A1a
Content for sub-subsection A1a.

## Section B
Content for section B.

# Another Main Title
Content for another main section.

## Final Section
Final content here.`;

  const emptySectionsMarkdown = `# Title 1

## Empty Section

# Title 2
Some content here.

## Another Empty

# Title 3`;

  describe('parseMarkdownSections', () => {
    it('should parse simple markdown correctly', () => {
      const sections = parseMarkdownSections(simpleMarkdown);

      expect(sections).toHaveLength(3);
      expect(sections[0].level).toBe(1);
      expect(sections[0].content).toContain('# Title 1');
      expect(sections[0].content).toContain(
        'This is the first section content'
      );

      expect(sections[1].level).toBe(2);
      expect(sections[1].content).toContain('## Subtitle');
      expect(sections[1].content).toContain('This is content under subtitle');

      expect(sections[2].level).toBe(1);
      expect(sections[2].content).toContain('# Title 2');
      expect(sections[2].content).toContain('This is the second section');
    });

    it('should parse complex markdown with multiple heading levels', () => {
      const sections = parseMarkdownSections(complexMarkdown);

      expect(sections).toHaveLength(7);
      expect(sections[0].content).toContain('# Main Title');
      expect(sections[1].content).toContain('## Section A');
      expect(sections[2].content).toContain('### Subsection A1');
      expect(sections[3].content).toContain('#### Sub-subsection A1a');
      expect(sections[4].content).toContain('## Section B');
      expect(sections[5].content).toContain('# Another Main Title');
      expect(sections[6].content).toContain('## Final Section');
    });

    it('should handle empty sections when includeEmptySections is true', () => {
      const options: ParseOptions = { includeEmptySections: true };
      const sections = parseMarkdownSections(emptySectionsMarkdown, options);

      expect(sections).toHaveLength(5);
      expect(sections[0].content).toContain('# Title 1');
      expect(sections[0].content.trim()).toBe('# Title 1');
      expect(sections[1].content).toContain('## Empty Section');
      expect(sections[1].content.trim()).toBe('## Empty Section');
      expect(sections[3].content).toContain('## Another Empty');
      expect(sections[3].content.trim()).toBe('## Another Empty');
    });

    it('should include empty sections by default', () => {
      const sections = parseMarkdownSections(emptySectionsMarkdown);

      expect(sections).toHaveLength(5);
      expect(sections[0].content).toContain('# Title 1');
      expect(sections[1].content).toContain('## Empty Section');
      expect(sections[3].content).toContain('## Another Empty');
    });

    it('should handle markdown without headings', () => {
      const noHeadings = 'Just some content without any headings.';
      const sections = parseMarkdownSections(noHeadings);

      expect(sections).toHaveLength(1);
      expect(sections[0].level).toBeUndefined();
      expect(sections[0].content).toBe(noHeadings);
    });

    it('should handle empty content', () => {
      const sections = parseMarkdownSections('');
      expect(sections).toHaveLength(1);
      expect(sections[0].content).toBe('');
      expect(sections[0].level).toBeUndefined();
    });

    it('should respect trimWhitespace option', () => {
      const content = `# Title
  Content with spaces
  `;

      const trimmed = parseMarkdownSections(content, { trimWhitespace: true });
      const notTrimmed = parseMarkdownSections(content, {
        trimWhitespace: false,
      });

      expect(trimmed[0].content).toBe('# Title\n  Content with spaces');
      expect(notTrimmed[0].content).toBe('# Title\n  Content with spaces\n  ');
    });
  });
});
