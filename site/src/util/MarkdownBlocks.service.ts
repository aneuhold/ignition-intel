import { satteri } from '@astrojs/markdown-satteri';

/** A run of rendered markdown, or an image that stands in a paragraph of its own. */
export type MarkdownBlock =
  { kind: 'html'; html: string } | { kind: 'image'; src: string; alt: string; caption?: string };

/**
 * Renders markdown strings that live in frontmatter fields. Images that stand alone come back
 * as separate blocks, so a page can frame them with its own component.
 */
class MarkdownBlocksService {
  /**
   * A line holding only `![alt](url)` or `![alt](url "caption")`. The capture groups are the
   * alt text, the URL, and the caption.
   */
  static readonly #IMAGE_LINE = /^!\[([^\]]*)\]\(<?([^\s)>]+)>?(?:\s+"([^"]*)")?\)$/;

  /** Opening or closing line of a fenced code block. */
  static readonly #FENCE = /^\s*(?:```|~~~)/;

  readonly #renderer = satteri().createRenderer({ syntaxHighlight: false });

  /**
   * Splits markdown at its standalone images and renders everything between them to HTML.
   *
   * @param markdown Markdown source
   */
  async parse(markdown: string): Promise<MarkdownBlock[]> {
    const blocks: MarkdownBlock[] = [];
    let text: string[] = [];
    let fenced = false;

    const flush = async (): Promise<void> => {
      const source = text.join('\n').trim();
      text = [];
      if (!source) return;
      const { code } = await (await this.#renderer).render(source);
      blocks.push({ kind: 'html', html: code });
    };

    for (const line of markdown.split('\n')) {
      if (MarkdownBlocksService.#FENCE.test(line)) fenced = !fenced;
      const image = fenced ? null : MarkdownBlocksService.#IMAGE_LINE.exec(line.trim());
      if (!image) {
        text.push(line);
        continue;
      }
      await flush();
      const [, alt, src, caption] = image;
      blocks.push({ kind: 'image', src, alt, caption: caption || undefined });
    }
    await flush();
    return blocks;
  }
}

const markdownBlocksService = new MarkdownBlocksService();
export default markdownBlocksService;
