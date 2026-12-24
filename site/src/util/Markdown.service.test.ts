import { describe, expect, it } from 'vitest';
import markdownService from './Markdown.service';

describe('MarkdownService', () => {
  it('renders bold, lists, links, and images', async () => {
    const html = await markdownService.toHtml(
      '**Bold** and [a link](https://example.com)\n\n- one\n- two\n\n![A room](https://example.com/room.jpg)',
      3
    );
    expect(html).toContain('<strong>Bold</strong>');
    expect(html).toContain('<a href="https://example.com">a link</a>');
    expect(html).toContain('<li>one</li>');
    expect(html).toMatch(/<img[^>]*src="https:\/\/example\.com\/room\.jpg"[^>]*>/);
    expect(html).toContain('alt="A room"');
  });

  it('shifts headings so the highest sits at the top level and nesting is kept', async () => {
    const html = await markdownService.toHtml('# Day one\n\n## Morning', 3);
    expect(html).toMatch(/<h3[^>]*>Day one<\/h3>/);
    expect(html).toMatch(/<h4[^>]*>Morning<\/h4>/);
  });

  it('never goes below the lowest heading level', async () => {
    const html = await markdownService.toHtml('# One\n\n###### Six', 3);
    expect(html).toMatch(/<h6[^>]*>Six<\/h6>/);
  });
});
