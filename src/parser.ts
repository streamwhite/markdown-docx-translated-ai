import { DEFAULT_OPTIONS } from './constants.js';
import { MarkdownSection, ParseOptions } from './types.js';

export function parseMarkdownSections(
  content: string,
  options: ParseOptions = DEFAULT_OPTIONS
): MarkdownSection[] {
  const sections: MarkdownSection[] = [];
  const lines = content.split('\n');
  let i = 0;
  let inCodeBlock = false;

  // First, collect any content before the first heading
  const beforeFirstHeading: string[] = [];
  while (i < lines.length) {
    const line = lines[i];

    // Check for code block markers
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
    }

    // Only check for headings if not in code block
    const headingMatch = !inCodeBlock && line.match(/^(#{1,6})\s+(.+)$/);

    if (headingMatch) {
      // Found first heading, stop collecting before content
      break;
    }

    beforeFirstHeading.push(line);
    i++;
  }

  // If there's content before first heading, add it as a section
  if (beforeFirstHeading.length > 0) {
    const beforeContent = beforeFirstHeading.join('\n');
    sections.push({
      content: options.trimWhitespace ? beforeContent.trim() : beforeContent,
      level: undefined,
    });
  }

  // Now process headings and their content
  while (i < lines.length) {
    const line = lines[i];

    // Check for code block markers
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
    }

    // Only check for headings if not in code block
    const headingMatch = !inCodeBlock && line.match(/^(#{1,6})\s+(.+)$/);

    if (headingMatch) {
      // Found a heading - collect everything until next heading
      const heading = headingMatch[2].trim();
      const level = headingMatch[1].length;
      const sectionLines: string[] = [];

      // Move to next line and collect content until next heading
      i++;
      while (i < lines.length) {
        const nextLine = lines[i];

        // Check for code block markers
        if (nextLine.trim().startsWith('```')) {
          inCodeBlock = !inCodeBlock;
        }

        // Only check for headings if not in code block
        const nextHeadingMatch =
          !inCodeBlock && nextLine.match(/^(#{1,6})\s+(.+)$/);

        if (nextHeadingMatch) {
          // Found next heading, stop collecting
          break;
        }

        sectionLines.push(nextLine);
        i++;
      }

      // Create section content with heading merged in
      const headingLine = '#'.repeat(level) + ' ' + heading;
      const sectionContent = [headingLine, ...sectionLines].join('\n');

      // Always include sections (empty sections are now always included)
      sections.push({
        content: options.trimWhitespace
          ? sectionContent.trim()
          : sectionContent,
        level,
      });
    } else {
      // No heading found, move to next line
      i++;
    }
  }

  return sections;
}
