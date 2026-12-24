import { gsap } from 'gsap';
import motionService from '$util/Motion.service';
import sceneDrawingService from '$util/SceneDrawing.service';
import emberFieldService, { type EmberHandOff } from './EmberField.service';
import introService from './Intro.service';

/**
 * Runs the home page's opening as one sequence: the first-visit intro, the hero drawing itself
 * in, embers rising through it, and then, as the page scrolls, the embers settling onto the
 * walls of the scene diagram while the diagram draws over them.
 *
 * Expects, inside the scene: `[data-ember-field]` (canvas), `[data-scene-glow]`,
 * `[data-hero-title]`, `[data-hero-notes]` (SVG), `[data-flicker]`, and `[data-scene-plan]`
 * (the diagram SVG, with a `[data-plan-walls]` group).
 */
class HomeSceneService {
  /**
   * Starts the sequence and returns the cleanup that reverts it.
   *
   * @param scene Element holding the hero and the scene diagram
   */
  attach(scene: HTMLElement): () => void {
    const intro = introService.attach();
    const media = gsap.matchMedia(scene);
    let stopEmbers = (): void => undefined;
    let attached = true;

    media.add(motionService.allowedQuery, () => {
      const handOff: EmberHandOff = { settle: 0, risen: 0, remaining: 1 };
      const entrance = this.#entrance(scene, handOff, intro.playing);
      this.#flicker();
      this.#handOver(scene, handOff);

      void (async () => {
        await intro.cue;
        if (!attached) return;
        entrance.play();
        const canvas = scene.querySelector<HTMLCanvasElement>('[data-ember-field]');
        const walls = scene.querySelectorAll<SVGPathElement>('[data-plan-walls] path');
        if (canvas) stopEmbers = emberFieldService.run(canvas, [...walls], handOff);
      })();

      return () => {
        stopEmbers();
      };
    });

    return () => {
      attached = false;
      intro.detach();
      media.revert();
    };
  }

  /**
   * Builds the hero's entrance, paused: the annotations draw around the flame and the embers
   * come up. The headline is only uncovered after an intro, which has hidden it until now.
   *
   * @param scene Element holding the hero
   * @param handOff Ember values; the entrance raises `risen`
   * @param afterIntro Whether an intro plays first
   */
  #entrance(scene: HTMLElement, handOff: EmberHandOff, afterIntro: boolean): gsap.core.Timeline {
    const { draw, glide, draft } = motionService.tokens();
    const timeline = gsap.timeline({ paused: true, defaults: { ease: draft } });
    timeline.to(handOff, { risen: 1, duration: draw }, 0);

    const title = scene.querySelector('[data-hero-title]');
    if (title && afterIntro) {
      const { from, to } = sceneDrawingService.wipeClips('right');
      timeline.fromTo(title, from, { ...to, duration: draw }, 0);
    }
    const notes = scene.querySelector<SVGSVGElement>('[data-hero-notes]');
    if (notes) {
      const { strokes, fades } = sceneDrawingService.partsOf(notes);
      timeline
        .from(strokes, { drawSVG: 0, duration: draw, stagger: 0.12 }, glide)
        .from(fades, { opacity: 0, duration: glide }, draw + glide);
    }
    return timeline;
  }

  /** Lets the flame lean and stretch a little from its base while it is on screen. */
  #flicker(): void {
    const { draw } = motionService.tokens();
    gsap.fromTo(
      '[data-flicker]',
      { scaleY: 1, skewX: -0.8, transformOrigin: '50% 100%' },
      {
        scaleY: 1.03,
        skewX: 0.8,
        duration: draw * 2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        scrollTrigger: { trigger: '[data-flicker]', toggleActions: 'play pause resume pause' }
      }
    );
  }

  /**
   * Ties the hand-off to scroll: as the scene diagram comes up the page the glow dims, the
   * embers settle onto its walls, and the plan draws over them.
   *
   * @param scene Element holding the hero and the scene diagram
   * @param handOff Ember values the scroll drives
   */
  #handOver(scene: HTMLElement, handOff: EmberHandOff): void {
    const plan = scene.querySelector<SVGSVGElement>('[data-scene-plan]');
    if (!plan) return;
    const [walls, ...details] = [...plan.querySelectorAll<SVGGElement>('[data-draw-step]')].map(
      (step) => sceneDrawingService.partsOf(step)
    );
    const timeline = gsap
      .timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: plan, start: 'top bottom', end: 'top 40%', scrub: 0.4 }
      })
      .to('[data-scene-glow]', { opacity: 0, duration: 0.8 }, 0)
      .to(handOff, { settle: 1, duration: 0.65 }, 0)
      .from(walls.strokes, { drawSVG: 0, duration: 0.3, stagger: 0.03 }, 0.5)
      .to(handOff, { remaining: 0, duration: 0.2 }, 0.85);
    for (const { strokes, fades } of details) {
      timeline.from(strokes, { drawSVG: 0, duration: 0.2, stagger: 0.008 }, 0.65);
      if (fades.length > 0) timeline.from(fades, { opacity: 0, duration: 0.1 }, 0.9);
    }
  }
}

const homeSceneService = new HomeSceneService();
export default homeSceneService;
