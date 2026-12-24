/**
 * Numbers courses by their position in display order, so numbering follows the CMS order
 * without being stored anywhere.
 */
class CourseNumberService {
  /** Prefix on every evidence number: the Ignition Intel initials. */
  static readonly #PREFIX = 'II';

  /** Slug words skipped when building the initials suffix. */
  static readonly #SKIPPED_WORDS = new Set(['a', 'an', 'and', 'for', 'in', 'of', 'the', 'to']);

  /** Longest initials suffix, so long titles don't produce long numbers. */
  static readonly #MAX_INITIALS = 4;

  /**
   * Two-digit course number, e.g. `03`.
   *
   * @param index The course's 0-based position in display order
   */
  number(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  /**
   * Evidence number like `II-03-CBFI`: the prefix, the course number, and the initials of the
   * slug's significant words.
   *
   * @param slug The course's collection id
   * @param index The course's 0-based position in display order
   */
  evidence(slug: string, index: number): string {
    const initials = slug
      .split('-')
      .filter((word) => word.length > 0 && !CourseNumberService.#SKIPPED_WORDS.has(word))
      .map((word) => word.charAt(0).toUpperCase())
      .slice(0, CourseNumberService.#MAX_INITIALS)
      .join('');
    return [CourseNumberService.#PREFIX, this.number(index), initials].filter(Boolean).join('-');
  }
}

const courseNumberService = new CourseNumberService();
export default courseNumberService;
