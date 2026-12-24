import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';

/** The strokes DrawSVG draws and the parts that fade in, for one annotation layer. */
interface LayerParts {
  strokes: SVGElement[];
  fades: SVGElement[];
}

/**
 * Draws the method walkthrough's annotation layers onto its scene diagram with scroll, one
 * layer per step.
 *
 * - With a mouse or trackpad, on a screen the section fits, the section pins and the steps
 *   light up in turn beside the diagram.
 * - Everywhere else (`data-walkthrough="flow"`) nothing pins: the diagram sticks near the top
 *   while the steps scroll past it, each drawing its layer as it arrives.
 *
 * Expects, inside `[data-walkthrough]`: `[data-walkthrough-pin]` (the pinned wrapper), one
 * `[data-walkthrough-step]` and one `[data-walkthrough-layer]` per step,
 * `[data-walkthrough-progress]` (a rule that fills), and `[data-walkthrough-heat]` (light that
 * grows with progress).
 */
class MethodWalkthroughService {
  /** Viewport heights of scroll per step while pinned. */
  static readonly #SCROLL_PER_STEP = 0.5;

  /** Opacity of steps that are not the active one while pinned. */
  static readonly #INACTIVE_OPACITY = 0.65;

  /** Where the steps and diagram sit side by side and scrolling is not a touch gesture. */
  static readonly #PINNABLE = '(min-width: 64rem) and (min-height: 40rem) and (pointer: fine)';

  /** Share of a step's scroll its layer draws in. The rest holds the finished drawing. */
  static readonly #DRAW = 0.6;

  /** Stroked SVG shapes that DrawSVG can draw. */
  static readonly #STROKES = 'path, line, polyline, polygon, rect, circle, ellipse';

  constructor() {
    gsap.registerPlugin(DrawSVGPlugin);
  }

  /**
   * Attaches the walkthrough on the page, if there is one.
   */
  attach(): () => void {
    const section = document.querySelector<HTMLElement>('[data-walkthrough]');
    const pin = section?.querySelector<HTMLElement>('[data-walkthrough-pin]');
    if (!section || !pin) return () => undefined;
    const matchMedia = gsap.matchMedia(section);

    matchMedia.add(
      {
        motion: '(prefers-reduced-motion: no-preference)',
        pinnable: MethodWalkthroughService.#PINNABLE
      },
      (context) => {
        const { motion = false, pinnable = false } = context.conditions ?? {};
        if (!motion) return;
        // Pinning a section taller than the screen would hide its last steps.
        if (pinnable && pin.offsetHeight <= window.innerHeight) {
          this.#pin(section, pin);
          return;
        }
        section.dataset.walkthrough = 'flow';
        this.#flow(section);
        return () => {
          section.dataset.walkthrough = '';
        };
      }
    );

    return () => {
      matchMedia.revert();
    };
  }

  /**
   * Pins the section and scrubs one timeline through every step.
   *
   * @param section The walkthrough section
   * @param pin The wrapper that is held in place
   */
  #pin(section: HTMLElement, pin: HTMLElement): void {
    const steps = gsap.utils.toArray<HTMLElement>('[data-walkthrough-step]');
    const inactive = MethodWalkthroughService.#INACTIVE_OPACITY;
    const fade = MethodWalkthroughService.#DRAW / 2;
    const timeline = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () =>
          `+=${steps.length * window.innerHeight * MethodWalkthroughService.#SCROLL_PER_STEP}`,
        pin,
        scrub: 0.4,
        invalidateOnRefresh: true,
        // Refreshes this trigger first, so the ones below it account for the pin's spacer.
        refreshPriority: 1
      }
    });

    gsap.set(steps.slice(1), { opacity: inactive });
    for (const [index, layer] of this.#layers().entries()) {
      this.#draw(timeline, layer, index);
      if (index === 0) continue;
      timeline
        .to(steps[index], { opacity: 1, duration: fade }, index)
        .to(steps[index - 1], { opacity: inactive, duration: fade }, index);
    }
    this.#warm(timeline, steps.length);
  }

  /**
   * Draws each layer as its step scrolls up to the diagram.
   *
   * @param section The walkthrough section
   */
  #flow(section: HTMLElement): void {
    const layers = this.#layers();
    for (const [index, step] of gsap.utils
      .toArray<HTMLElement>('[data-walkthrough-step]')
      .entries()) {
      const layer = layers.at(index);
      if (!layer) continue;
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: step, start: 'top 92%', end: 'top 68%', scrub: 0.4 }
      });
      this.#draw(timeline, layer, 0);
    }
    const progress = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: section.querySelector('ol'),
        start: 'top 80%',
        end: 'bottom 80%',
        scrub: 0.4
      }
    });
    this.#warm(progress, 1);
  }

  /**
   * Adds one layer's drawing to a timeline.
   *
   * @param timeline The timeline to add to
   * @param parts The layer's strokes and fading parts
   * @param at Position in the timeline, where each step is one unit long
   */
  #draw(timeline: gsap.core.Timeline, parts: LayerParts, at: number): void {
    const { strokes, fades } = parts;
    const draw = MethodWalkthroughService.#DRAW;
    if (strokes.length > 0) {
      timeline.from(
        strokes,
        { drawSVG: 0, duration: draw * 0.7, stagger: (draw * 0.3) / strokes.length },
        at
      );
    }
    if (fades.length > 0) {
      timeline.from(fades, { opacity: 0, duration: draw * 0.5 }, at + draw * 0.5);
    }
  }

  /**
   * Fills the progress rule and grows the light behind the section.
   *
   * @param timeline The timeline to add to
   * @param duration How long the fill takes, in timeline units
   */
  #warm(timeline: gsap.core.Timeline, duration: number): void {
    timeline
      .fromTo('[data-walkthrough-progress]', { scaleY: 0 }, { scaleY: 1, duration }, 0)
      .fromTo('[data-walkthrough-heat]', { opacity: 0 }, { opacity: 1, duration }, 0);
  }

  /**
   * Every annotation layer, split into the strokes DrawSVG can draw and the parts that fade
   * instead: text, `[data-draw-fade]` shapes, and dashed strokes (DrawSVG draws with
   * `stroke-dasharray`, which would replace their dashes).
   */
  #layers(): LayerParts[] {
    return gsap.utils.toArray<SVGGElement>('[data-walkthrough-layer]').map((layer) => {
      const strokes: SVGElement[] = [];
      const fades = [...layer.querySelectorAll<SVGElement>('text, [data-draw-fade]')];
      for (const shape of layer.querySelectorAll<SVGElement>(MethodWalkthroughService.#STROKES)) {
        if (shape.hasAttribute('data-draw-fade')) continue;
        (shape.hasAttribute('stroke-dasharray') ? fades : strokes).push(shape);
      }
      return { strokes, fades };
    });
  }
}

const methodWalkthroughService = new MethodWalkthroughService();
export default methodWalkthroughService;
