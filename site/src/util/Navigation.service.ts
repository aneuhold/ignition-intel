/** A page in the site navigation. */
interface NavigationPage {
  href: string;
  label: string;
}

/**
 * The site's main pages, and which one a visitor is on.
 */
class NavigationService {
  /** Every main page, in menu order. */
  readonly pages: readonly NavigationPage[] = [
    { href: '/', label: 'Home' },
    { href: '/courses', label: 'Courses' },
    { href: '/about', label: 'About' },
    { href: '/contact', label: 'Contact' }
  ];

  /**
   * Whether a page, or a page nested under it, is the one being shown. Built pages report
   * their path with an `.html` extension, which is ignored.
   *
   * @param href Path of the page to test
   * @param pathname Path of the page being shown
   */
  isCurrent(href: string, pathname: string): boolean {
    const path = pathname.replace(/\.html$/, '');
    return path === href || path.startsWith(`${href}/`);
  }
}

const navigationService = new NavigationService();
export default navigationService;
