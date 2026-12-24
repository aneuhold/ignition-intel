import { gsap } from 'gsap';
import motionService from '$util/Motion.service';
import sceneDrawingService from '$util/SceneDrawing.service';

/**
 * Ties the method walkthrough to scroll: each step in turn becomes the active one while its
 * annotation layer draws onto the scene diagram.
 *
 * Where the steps and diagram fit side by side the section pins, and scrolling scrubs through
 * the steps, snapping to the end of each so the diagram rests fully drawn. Everywhere else the
 * steps scroll normally and each layer draws as its step comes up the screen.
 *
 * Expects, inside the section: `[data-walkthrough-pin]` (the pinned wrapper), one
 * `[data-walkthrough-step]` and one `[data-walkthrough-layer]` per step, and an optional
 * `[data-walkthrough-progress]` rule. The active step carries `data-active`, and the section
 * carries `data-tracking` while steps are being tracked.
 */
class MethodWalkthroughService {
  /** Viewport heights of scroll per step while pinned. */
  static readonly #SCROLL_PER_STEP = 0.55;

  /**
   * Only pin where the steps and diagram sit side by side, and with a mouse or trackpad: on
   * touch screens a pinned, snapping section fights the swipe.
   */
  static readonly #PINNABLE = '(min-width: 64rem) and (pointer: fine)';

  /** Timeline time each layer takes to draw, out of one unit per step. */
  static readonly #DRAW = 0.8;

  /**
   * Starts the walkthrough and returns the cleanup that reverts it.
   *
   * @param section The walkthrough section
   */
  attach(section: HTMLElement): () => void {
    const pin = section.querySelector<HTMLElement>('[data-walkthrough-pin]');
    const steps = [...section.querySelectorAll<HTMLElement>('[data-walkthrough-step]')];
    const layers = [...section.querySelectorAll<SVGGElement>('[data-walkthrough-layer]')];
    const progress = section.querySelector<HTMLElement>('[data-walkthrough-progress]');
    if (!pin || steps.length === 0) return () => undefined;

    const media = gsap.matchMedia(section);
    media.add(
      { allowed: motionService.allowedQuery, pinnable: MethodWalkthroughService.#PINNABLE },
      ({ conditions }) => {
        if (!conditions?.allowed) return;
        section.dataset.tracking = '';
        // A pinned section taller than the viewport would hide its last steps.
        if (conditions.pinnable && pin.offsetHeight <= window.innerHeight) {
          this.#pin(section, pin, steps, layers, progress);
        } else {
          this.#follow(steps, layers, progress);
        }
        return () => {
          delete section.dataset.tracking;
          this.#activate(steps, -1);
        };
      }
    );
    return () => {
      media.revert();
    };
  }

  /**
   * Pins the section and scrubs through the steps.
   *
   * @param section The walkthrough section
   * @param pin The wrapper to pin
   * @param steps The step elements, in order
   * @param layers The annotation layer for each step
   * @param progress Rule that fills as the steps advance
   */
  #pin(
    section: HTMLElement,
    pin: HTMLElement,
    steps: HTMLElement[],
    layers: SVGGElement[],
    progress: HTMLElement | null
  ): void {
    const timeline = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate: () => {
        this.#activate(steps, Math.min(steps.length - 1, Math.floor(timeline.time())));
      },
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () =>
          `+=${steps.length * window.innerHeight * MethodWalkthroughService.#SCROLL_PER_STEP}`,
        pin,
        scrub: 0.4,
        snap: {
          snapTo: 'labels',
          duration: { min: 0.2, max: 0.5 },
          delay: 0.08,
          // Rest at the nearest step rather than throwing past several after a fast scroll.
          inertia: false,
          ease: motionService.tokens().draft
        },
        invalidateOnRefresh: true,
        // Setting a priority makes ScrollTrigger refresh in page order, so triggers below
        // this pin account for its spacer no matter which script created them first.
        refreshPriority: 1
      }
    });
    timeline.addLabel('start', 0);
    for (const index of steps.keys()) {
      const layer = layers.at(index);
      if (layer) timeline.add(this.#draw(layer), index);
      timeline.addLabel(`step-${index + 1}`, index + MethodWalkthroughService.#DRAW);
    }
    if (progress) {
      timeline.fromTo(progress, { scaleY: 0 }, { scaleY: 1, duration: steps.length }, 0);
    }
    this.#activate(steps, 0);
  }

  /**
   * Draws each layer as its step scrolls up the screen.
   *
   * @param steps The step elements, in order
   * @param layers The annotation layer for each step
   * @param progress Rule that fills as the steps advance
   */
  #follow(steps: HTMLElement[], layers: SVGGElement[], progress: HTMLElement | null): void {
    for (const [index, step] of steps.entries()) {
      const layer = layers.at(index);
      if (!layer) continue;
      gsap
        .timeline({
          scrollTrigger: {
            trigger: step,
            start: 'top 88%',
            end: 'top 62%',
            scrub: 0.4,
            onEnter: () => {
              this.#activate(steps, index);
            },
            onLeaveBack: () => {
              this.#activate(steps, index - 1);
            }
          }
        })
        .add(this.#draw(layer));
    }
    const list = progress?.parentElement;
    if (progress && list) {
      gsap.fromTo(
        progress,
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          scrollTrigger: { trigger: list, start: 'top 80%', end: 'bottom 80%', scrub: 0.4 }
        }
      );
    }
  }

  /**
   * Builds the tween that draws one annotation layer: strokes first, then its labels.
   *
   * @param layer The layer's SVG group
   */
  #draw(layer: SVGGElement): gsap.core.Timeline {
    const draw = MethodWalkthroughService.#DRAW;
    const { strokes, fades } = sceneDrawingService.partsOf(layer);
    const timeline = gsap.timeline({ defaults: { ease: 'none' } });
    if (strokes.length > 0) {
      timeline.from(
        strokes,
        { drawSVG: 0, duration: draw * 0.7, stagger: (draw * 0.3) / strokes.length },
        0
      );
    }
    if (fades.length > 0) {
      timeline.from(fades, { opacity: 0, duration: draw * 0.4 }, draw * 0.4);
    }
    return timeline;
  }

  /**
   * Marks one step as the active one.
   *
   * @param steps The step elements, in order
   * @param active Index of the active step, or -1 for none
   */
  #activate(steps: HTMLElement[], active: number): void {
    for (const [index, step] of steps.entries()) {
      step.toggleAttribute('data-active', index === active);
    }
  }
}

const methodWalkthroughService = new MethodWalkthroughService();
export default methodWalkthroughService;
