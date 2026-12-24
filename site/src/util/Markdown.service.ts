import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';

/**
 * Renders markdown that lives in a frontmatter field, which Astro leaves as a plain string,
 * with the same processor Astro uses for markdown files.
 */
class MarkdownService {
  /** Matches the opening or closing tag of any heading. */
  static readonly #HEADING_TAG = /(<\/?h)([1-6])\b/g;

  /** HTML has no heading below this level. */
  static readonly #LOWEST_LEVEL = 6;

  #renderer: ReturnType<typeof createSatteriMarkdownProcessor> | undefined;

  /**
   * Renders markdown to HTML. Headings keep their nesting but shift so the highest one sits at
   * `topLevel`, whatever level the author started from.
   *
   * @param markdown The markdown source
   * @param topLevel The level the highest heading should have in the page's outline
   */
  async toHtml(markdown: string, topLevel: number): Promise<string> {
    this.#renderer ??= createSatteriMarkdownProcessor();
    const { code } = await (await this.#renderer).render(markdown);
    const levels = [...code.matchAll(MarkdownService.#HEADING_TAG)].map((match) =>
      Number(match[2])
    );
    const shift = topLevel - Math.min(...levels);
    return code.replace(
      MarkdownService.#HEADING_TAG,
      (_tag, opening: string, level: string) =>
        `${opening}${Math.min(Number(level) + shift, MarkdownService.#LOWEST_LEVEL)}`
    );
  }
}

const markdownService = new MarkdownService();
export default markdownService;
