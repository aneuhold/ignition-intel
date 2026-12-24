import { gsap } from 'gsap';
import motionTokensService from '$util/motion/MotionTokens.service';
import pageMotionService from '$util/motion/PageMotion.service';

/** One step of the walkthrough and the parts of its annotation layer. */
interface WalkthroughStep {
  item: HTMLElement;
  /** Shapes DrawSVG draws. */
  strokes: SVGElement[];
  /** Text, fills, and dashed shapes, which fade in instead. */
  fades: SVGElement[];
}

/**
 * Draws a scene diagram one annotation layer at a time as its list of steps scrolls. Where
 * the list and diagram fit the window side by side, the section pins, the steps scrub with
 * scroll, and scroll snaps to the end of each step. Everywhere else each layer draws when its
 * step scrolls up into view, and undraws on the way back.
 *
 * Expects, inside the section: `[data-walkthrough-pin]` (the pinned wrapper), one
 * `[data-walkthrough-step]` and one `[data-walkthrough-layer]` per step, and an optional
 * `[data-walkthrough-progress]` rule.
 */
class MethodWalkthroughService {
  /** Stroked SVG shapes that DrawSVG can draw. */
  static readonly #STROKES = 'path, rect, circle, ellipse';

  /** Viewport heights of scroll per step while pinned. */
  static readonly #SCROLL_PER_STEP = 0.55;

  /** Opacity of the steps that are not the active one. Their text stays above 4.5:1. */
  static readonly #INACTIVE_OPACITY = 0.62;

  /** Height of the sticky site header, in pixels, which the pinned section sits below. */
  static readonly #HEADER = 64;

  /**
   * Pinning needs the two columns side by side, room for all seven steps, and a mouse or
   * trackpad: on touch screens a pinned, snapping section fights the swipe.
   */
  static readonly #PINNABLE = '(min-width: 64rem) and (min-height: 44rem) and (pointer: fine)';

  /** Where a step's top must reach before its layer draws in the unpinned layout. */
  static readonly #STEP_START = 'top 72%';

  /** Timeline time each layer takes to draw while pinned, out of one unit per step. */
  static readonly #DRAW = 0.8;

  /**
   * Starts the walkthrough and returns the cleanup that reverts it.
   *
   * @param section The walkthrough section
   */
  attach(section: HTMLElement): () => void {
    const { allowedQuery } = pageMotionService;
    const matchMedia = gsap.matchMedia();
    matchMedia.add(
      {
        allowed: allowedQuery,
        pinnable: `${allowedQuery} and ${MethodWalkthroughService.#PINNABLE}`
      },
      (context) => {
        const { allowed, pinnable } = context.conditions ?? {};
        const pin = section.querySelector<HTMLElement>('[data-walkthrough-pin]');
        if (!allowed || !pin) return;
        const steps = this.#collect(section);
        // A pinned section taller than the space below the header would hide its last steps.
        const fits = pin.offsetHeight <= window.innerHeight - MethodWalkthroughService.#HEADER;
        if (pinnable && fits) this.#pin(section, pin, steps);
        else this.#follow(steps);
      }
    );
    return () => {
      matchMedia.revert();
    };
  }

  /**
   * Pairs every step with its annotation layer, split into the strokes DrawSVG draws and the
   * parts that fade in: `text`, `[data-draw-fade]` shapes, and dashed shapes (DrawSVG draws
   * with `stroke-dasharray`, which would replace their dash pattern).
   *
   * @param section The walkthrough section
   */
  #collect(section: HTMLElement): WalkthroughStep[] {
    const layers = [...section.querySelectorAll<SVGGElement>('[data-walkthrough-layer]')];
    const items = [...section.querySelectorAll<HTMLElement>('[data-walkthrough-step]')];
    return items.map((item, index) => {
      const layer = layers.at(index);
      const shapes = [
        ...(layer?.querySelectorAll<SVGElement>(MethodWalkthroughService.#STROKES) ?? [])
      ];
      const fadesIn = (shape: SVGElement): boolean =>
        shape.hasAttribute('data-draw-fade') || shape.hasAttribute('stroke-dasharray');
      return {
        item,
        strokes: shapes.filter((shape) => !fadesIn(shape)),
        fades: [
          ...(layer?.querySelectorAll<SVGElement>('text') ?? []),
          ...shapes.filter((shape) => fadesIn(shape))
        ]
      };
    });
  }

  /**
   * Builds the pinned timeline scrubbed by scroll.
   *
   * @param section The walkthrough section
   * @param pin The wrapper that holds still
   * @param steps The steps and their layers
   */
  #pin(section: HTMLElement, pin: HTMLElement, steps: WalkthroughStep[]): void {
    const draw = MethodWalkthroughService.#DRAW;
    const inactive = MethodWalkthroughService.#INACTIVE_OPACITY;
    const timeline = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: section,
        start: `top ${MethodWalkthroughService.#HEADER}px`,
        end: () =>
          `+=${steps.length * window.innerHeight * MethodWalkthroughService.#SCROLL_PER_STEP}`,
        pin,
        scrub: 0.4,
        snap: {
          snapTo: 'labels',
          duration: { min: 0.2, max: 0.5 },
          delay: 0.08,
          ease: motionTokensService.ease('sweep')
        },
        invalidateOnRefresh: true
      }
    });
    timeline.addLabel('start', 0);
    gsap.set(
      steps.slice(1).map(({ item }) => item),
      { opacity: inactive }
    );

    for (const [index, { item, strokes, fades }] of steps.entries()) {
      if (strokes.length > 0) {
        timeline.from(
          strokes,
          { drawSVG: 0, duration: draw * 0.7, stagger: (draw * 0.3) / strokes.length },
          index
        );
      }
      if (fades.length > 0) {
        timeline.from(fades, { opacity: 0, duration: draw * 0.4 }, index + draw * 0.4);
      }
      const previous = steps.at(index - 1);
      if (index > 0 && previous) {
        timeline
          .to(item, { opacity: 1, duration: draw * 0.3 }, index)
          .to(previous.item, { opacity: inactive, duration: draw * 0.3 }, index);
      }
      timeline.addLabel(`step-${index + 1}`, index + draw);
    }

    const progress = section.querySelector<HTMLElement>('[data-walkthrough-progress]');
    if (progress) {
      timeline.fromTo(progress, { scaleY: 0 }, { scaleY: 1, duration: steps.length }, 0);
    }
  }

  /**
   * Draws each layer when its step scrolls into view, and undraws it on the way back.
   *
   * @param steps The steps and their layers
   */
  #follow(steps: WalkthroughStep[]): void {
    const slow = motionTokensService.duration('slow');
    const glide = motionTokensService.duration('glide');
    for (const { item, strokes, fades } of steps) {
      const timeline = gsap.timeline({
        defaults: { ease: motionTokensService.ease('sweep') },
        scrollTrigger: {
          trigger: item,
          start: MethodWalkthroughService.#STEP_START,
          toggleActions: 'play none none reverse'
        }
      });
      if (strokes.length > 0) {
        timeline.from(strokes, { drawSVG: 0, duration: slow, stagger: 0.03 }, 0);
      }
      if (fades.length > 0) {
        timeline.from(fades, { opacity: 0, duration: glide }, strokes.length > 0 ? glide : 0);
      }
    }
  }
}

const methodWalkthroughService = new MethodWalkthroughService();
export default methodWalkthroughService;
