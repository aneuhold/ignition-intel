import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import motionTokensService from './MotionTokens.service';

/**
 * One-time entrances driven by data attributes:
 * - `[data-split="load" | "scroll"]` headings rise in line by line behind a mask
 * - `[data-reveal]` blocks fade up as they scroll into view
 * - `[data-tag]` evidence tags drop in and settle into their tilt
 * - `[data-stamp]` rubber stamps land on the tag they mark
 *
 * Nothing repeats on scroll back. With reduced motion nothing is touched and
 * the content stays in its final state.
 */
class RevealService {
  /** How far down the viewport an element's top must reach before it reveals. */
  static readonly #START = 'top 88%';

  /**
   * Attaches every reveal on the page.
   *
   * @param cue Settles when `load` headings may start (after the home intro, or at once)
   */
  attach(cue: Promise<void>): () => void {
    let attached = true;
    let released = false;
    const waiting: gsap.core.Tween[] = [];
    const matchMedia = gsap.matchMedia();

    matchMedia.add('(prefers-reduced-motion: no-preference)', (context) => {
      const slow = motionTokensService.duration('slow');
      const soft = motionTokensService.ease('soft');

      // Lines can only be measured once the web fonts are in.
      void (async () => {
        await document.fonts.ready;
        if (!attached) return;
        context.add(() => {
          for (const heading of gsap.utils.toArray<HTMLElement>('[data-split]')) {
            const onLoad = heading.dataset.split === 'load';
            const tween = this.#splitReveal(heading, onLoad && !released);
            if (onLoad && !released) waiting.push(tween);
          }
        });
      })();

      const blocks = gsap.utils.toArray<HTMLElement>('[data-reveal]');
      gsap.set(blocks, { autoAlpha: 0, y: 32 });
      ScrollTrigger.batch(blocks, {
        start: RevealService.#START,
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, { autoAlpha: 1, y: 0, duration: slow, ease: soft, stagger: 0.08 })
      });

      this.#tags();
      this.#stamps();
    });

    void (async () => {
      await cue;
      if (!attached) return;
      released = true;
      for (const tween of waiting) tween.play();
    })();

    return () => {
      attached = false;
      matchMedia.revert();
    };
  }

  /**
   * Splits a heading into masked lines and raises them into view. The split
   * is reverted once the lines are in, so the heading rewraps normally on
   * resize.
   *
   * @param heading The heading to reveal
   * @param paused Whether to wait for an explicit `play()`
   */
  #splitReveal(heading: HTMLElement, paused: boolean): gsap.core.Tween {
    const split = SplitText.create(heading, { type: 'lines', mask: 'lines' });
    // Tight display leading lets glyphs overhang their line box. Pad the masks so commas and
    // descenders aren't clipped, and pull the margin back so the layout doesn't move.
    gsap.set(split.masks, { paddingBlock: '0.14em', marginBlock: '-0.14em' });
    gsap.set(heading, { visibility: 'visible' });
    return gsap.from(split.lines, {
      yPercent: 130,
      duration: motionTokensService.duration('slow'),
      ease: motionTokensService.ease('soft'),
      stagger: 0.08,
      paused,
      scrollTrigger:
        paused || heading.dataset.split === 'load'
          ? undefined
          : { trigger: heading, start: RevealService.#START, once: true },
      onComplete: () => {
        split.revert();
      }
    });
  }

  /**
   * Drops evidence tags in as they reach the viewport. The tag's resting tilt is the CSS
   * `rotate` property, which composes with the transform animated here.
   */
  #tags(): void {
    const tags = gsap.utils.toArray<HTMLElement>('[data-tag]');
    if (tags.length === 0) return;
    gsap.set(tags, {
      autoAlpha: 0,
      y: 64,
      rotation: (index: number) => (index % 2 === 0 ? -7 : 6)
    });
    ScrollTrigger.batch(tags, {
      start: RevealService.#START,
      once: true,
      onEnter: (batch) =>
        gsap.to(batch, {
          autoAlpha: 1,
          y: 0,
          rotation: 0,
          duration: motionTokensService.duration('slow'),
          ease: 'back.out(1.6)',
          stagger: 0.12
        })
    });
  }

  /**
   * Lands each stamp from above the page with a hard overshoot, once the tag under it is in.
   */
  #stamps(): void {
    for (const stamp of gsap.utils.toArray<HTMLElement>('[data-stamp]')) {
      gsap.fromTo(
        stamp,
        { autoAlpha: 0, scale: 2.6, rotation: -6 },
        {
          autoAlpha: 1,
          scale: 1,
          rotation: 0,
          duration: motionTokensService.duration('stamp'),
          delay: motionTokensService.duration('slow'),
          ease: motionTokensService.ease('thunk'),
          scrollTrigger: {
            trigger: stamp.closest('[data-tag]') ?? stamp,
            start: RevealService.#START,
            once: true
          }
        }
      );
    }
  }
}

const revealService = new RevealService();
export default revealService;
