import { describe, expect, it } from 'vitest';
import markdownBlocksService from './MarkdownBlocks.service';

describe('MarkdownBlocksService', () => {
  it('renders free-form markdown to one HTML block', async () => {
    const blocks = await markdownBlocksService.parse(
      '### Day one\n\nSome **bold** text and a [link](/contact).\n\n- One\n- Two'
    );
    expect(blocks).toHaveLength(1);
    const [block] = blocks;
    expect(block.kind).toBe('html');
    const html = block.kind === 'html' ? block.html : '';
    expect(html).toContain('Day one</h3>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<a href="/contact">link</a>');
    expect(html).toContain('<li>One</li>');
  });

  it('splits out images that stand alone, keeping the text around them in order', async () => {
    const blocks = await markdownBlocksService.parse(
      'Before\n\n![A burned chair](https://example.com/chair.jpg "The chair")\n\nAfter'
    );
    expect(blocks.map(({ kind }) => kind)).toEqual(['html', 'image', 'html']);
    expect(blocks[1]).toEqual({
      kind: 'image',
      src: 'https://example.com/chair.jpg',
      alt: 'A burned chair',
      caption: 'The chair'
    });
  });

  it('leaves image syntax inside a code fence alone', async () => {
    const blocks = await markdownBlocksService.parse('```\n![alt](x.jpg)\n```');
    expect(blocks.map(({ kind }) => kind)).toEqual(['html']);
  });

  it('returns nothing for empty markdown', async () => {
    expect(await markdownBlocksService.parse('  \n')).toEqual([]);
  });
});
