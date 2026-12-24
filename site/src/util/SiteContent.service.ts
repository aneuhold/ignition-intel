import type { CollectionEntry } from 'astro:content';
import { getCollection, getEntry } from 'astro:content';

/**
 * Typed accessors for the site's content collections. Singleton collections
 * (backed by exactly one file) wrap `getEntry` with the fixed entry id and a
 * not-found guard, so callers get a guaranteed-present, fully-typed entry
 * instead of repeating the lookup-and-throw dance at every call site.
 * Multi-entry collections come back already in display order.
 */
class SiteContentService {
  /**
   * Home-page content: hero title and tagline.
   */
  async home(): Promise<CollectionEntry<'home'>> {
    return this.#required(await getEntry('home', 'home'), 'home');
  }

  /**
   * About-page heading, introduction, photo, quick facts, and sections.
   */
  async about(): Promise<CollectionEntry<'about'>> {
    return this.#required(await getEntry('about', 'about'), 'about');
  }

  /**
   * Phone, email, and the contact-page note.
   */
  async contact(): Promise<CollectionEntry<'contact'>> {
    return this.#required(await getEntry('contact', 'contact'), 'contact');
  }

  /**
   * Social media links (e.g. LinkedIn, Instagram).
   */
  async socialMediaLinks(): Promise<CollectionEntry<'socialMediaLinks'>> {
    return this.#required(
      await getEntry('socialMediaLinks', 'social-media-links'),
      'socialMediaLinks'
    );
  }

  /**
   * Directory and review listings (e.g. Google Business Profile) used to
   * populate the JSON-LD `sameAs` array.
   */
  async businessProfiles(): Promise<CollectionEntry<'businessProfiles'>> {
    return this.#required(
      await getEntry('businessProfiles', 'business-profiles'),
      'businessProfiles'
    );
  }

  /**
   * All courses, sorted by ascending `order`, then newest `createdAt`, then
   * `id`. Entries without an `order` come last.
   */
  async courses(): Promise<CollectionEntry<'courses'>[]> {
    const entries = await getCollection('courses');
    return [...entries].sort((a, b) => {
      const aOrder = a.data.order ?? Number.POSITIVE_INFINITY;
      const bOrder = b.data.order ?? Number.POSITIVE_INFINITY;
      if (aOrder !== bOrder) return aOrder - bOrder;
      const createdDiff = b.data.createdAt.getTime() - a.data.createdAt.getTime();
      if (createdDiff !== 0) return createdDiff;
      return a.id.localeCompare(b.id);
    });
  }

  /**
   * The two-digit number a course is known by across the site.
   *
   * @param index The course's 0-based position in display order
   */
  courseNumber(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  /**
   * The contact-page link that pre-fills the form for a course.
   *
   * @param slug The course's collection id
   */
  courseInquiryHref(slug: string): string {
    return `/contact?course=${encodeURIComponent(slug)}`;
  }

  /**
   * The `tel:` link for a phone number in any display format.
   *
   * @param phone Phone number as shown to visitors
   */
  telHref(phone: string): string {
    return `tel:${phone.replace(/[^\d+]/g, '')}`;
  }

  /**
   * Throws a consistent "missing entry" error when a singleton lookup comes
   * back undefined, narrowing the result to a present entry.
   *
   * @param entry The entry returned by `getEntry`, possibly undefined
   * @param collection Collection name, used only for the error message
   */
  #required<T>(entry: T | undefined, collection: string): T {
    if (!entry) {
      throw new Error(`Missing ${collection} content entry`);
    }
    return entry;
  }
}

const siteContentService = new SiteContentService();
export default siteContentService;
