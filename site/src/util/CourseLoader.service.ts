import { glob, type Loader, type LoaderContext } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * Loads course files whose content is a `sections` list in frontmatter. Astro only renders a
 * file's own markdown body, so this renders each section's `body` as well and stores the
 * result beside it as `rendered`, in the shape `render()` from `astro:content` accepts.
 */
class CourseLoaderService {
  /** The part of a course's raw frontmatter this loader reads. */
  static readonly #SECTIONS = z.array(z.object({ title: z.string(), body: z.string() }));

  /**
   * Wraps Astro's `glob()` loader so every section arrives with its markdown rendered.
   *
   * @param options Which files to load, as passed to `glob()`
   */
  create(options: Parameters<typeof glob>[0]): Loader {
    const files = glob(options);
    return {
      name: 'course-loader',
      load: (context) =>
        files.load({
          ...context,
          parseData: async (entry) =>
            context.parseData({
              ...entry,
              data: await this.#withRenderedSections(entry.data, context)
            })
        })
    };
  }

  /**
   * Returns the frontmatter with `rendered` added to each section. Frontmatter whose sections
   * are missing or malformed comes back unchanged, so the collection schema reports the
   * problem.
   *
   * @param data Raw frontmatter of one course
   * @param context The loader context, for its markdown renderer
   */
  async #withRenderedSections<T extends Record<string, unknown>>(
    data: T,
    context: LoaderContext
  ): Promise<T> {
    const sections = CourseLoaderService.#SECTIONS.safeParse(data.sections);
    if (!sections.success) return data;
    return {
      ...data,
      sections: await Promise.all(
        sections.data.map(async (section) => ({
          ...section,
          rendered: await context.renderMarkdown(section.body)
        }))
      )
    };
  }
}

const courseLoaderService = new CourseLoaderService();
export default courseLoaderService;
