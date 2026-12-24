import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

/**
 * Shared GSAP setup: registers the plugins once and ties animation lifecycles to Astro's
 * client router, so every animation starts on `astro:page-load` and is reverted on
 * `astro:before-swap`.
 */
class PageMotionService {
  /** Media query every animation is gated on. With reduced motion nothing animates. */
  readonly allowedQuery = '(prefers-reduced-motion: no-preference)';

  /** Creates the singleton and registers the GSAP plugins. */
  constructor() {
    gsap.registerPlugin(CustomEase, DrawSVGPlugin, ScrollTrigger, SplitText);
  }

  /**
   * Runs `attach` on every page load and calls the cleanup it returns before the next page
   * swaps in. Pages without a matching element are skipped.
   *
   * @param selector Finds the element to animate
   * @param attach Starts the animations for that element and returns their cleanup
   */
  bindToPage(selector: string, attach: (element: HTMLElement) => () => void): void {
    let cleanup: (() => void) | undefined;
    const stop = (): void => {
      cleanup?.();
      cleanup = undefined;
    };
    document.addEventListener('astro:page-load', () => {
      stop();
      const element = document.querySelector<HTMLElement>(selector);
      if (element) cleanup = attach(element);
    });
    document.addEventListener('astro:before-swap', stop);
  }
}

const pageMotionService = new PageMotionService();
export default pageMotionService;
