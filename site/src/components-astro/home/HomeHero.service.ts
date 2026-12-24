import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import motionTokensService from '$util/motion/MotionTokens.service';
import pageMotionService from '$util/motion/PageMotion.service';
import type { AmbientEffect } from './AmbientEffect';
import emberFieldService from './EmberField.service';
import flameFlickerService from './FlameFlicker.service';
import introService from './Intro.service';

/**
 * Runs the home hero: the first-visit opening, then the headline and supporting text, then
 * the embers and the flicker of the flame, with a button that pauses those two.
 *
 * Expects, inside the hero: `[data-hero-title]`, any number of `[data-hero-fade]` blocks,
 * `[data-ember-field]`, `[data-flicker]`, `[data-flicker-glow]`, and a hidden
 * `[data-ambient-toggle]` button.
 */
class HomeHeroService {
  /**
   * Starts the hero and returns the cleanup that reverts it.
   *
   * @param hero The hero section
   */
  attach(hero: HTMLElement): () => void {
    const { cue, detach } = introService.attach();
    const cleanups = [detach, this.#reveal(hero, cue)];

    const effects: AmbientEffect[] = [];
    const canvas = hero.querySelector<HTMLCanvasElement>('[data-ember-field]');
    const flame = hero.querySelector<HTMLElement>('[data-flicker]');
    const glow = hero.querySelector<HTMLElement>('[data-flicker-glow]');
    if (canvas) effects.push(emberFieldService.attach(canvas, cue));
    if (flame && glow) effects.push(flameFlickerService.attach(flame, glow, cue));
    cleanups.push(...effects.map((effect) => effect.detach));

    const toggle = hero.querySelector<HTMLButtonElement>('[data-ambient-toggle]');
    if (toggle) cleanups.push(this.#bindToggle(toggle, effects));

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }

  /**
   * Raises the headline line by line and fades the supporting blocks in after it.
   *
   * @param hero The hero section
   * @param cue Settles when the text may start
   */
  #reveal(hero: HTMLElement, cue: Promise<void>): () => void {
    const title = hero.querySelector<HTMLElement>('[data-hero-title]');
    const blocks = hero.querySelectorAll<HTMLElement>('[data-hero-fade]');
    let attached = true;
    const matchMedia = gsap.matchMedia();
    matchMedia.add(pageMotionService.allowedQuery, (context) => {
      const duration = motionTokensService.duration('slow');
      const ease = motionTokensService.ease('soft');
      gsap.set(blocks, { autoAlpha: 0, y: 12 });
      void (async () => {
        // Lines can only be measured once the web fonts are in.
        await Promise.all([cue, document.fonts.ready]);
        if (!attached) return;
        context.add(() => {
          if (title) this.#raiseLines(title, duration, ease);
          gsap.to(blocks, { autoAlpha: 1, y: 0, duration, ease, stagger: 0.1, delay: 0.25 });
        });
      })();
    });
    return () => {
      attached = false;
      matchMedia.revert();
    };
  }

  /**
   * Splits a heading into masked lines and raises them into view. The split is reverted once
   * the lines are in, so the heading rewraps normally on resize.
   *
   * @param heading The heading to raise
   * @param duration Seconds each line takes
   * @param ease GSAP ease name
   */
  #raiseLines(heading: HTMLElement, duration: number, ease: string): void {
    const split = SplitText.create(heading, { type: 'lines', mask: 'lines' });
    gsap.set(heading, { visibility: 'visible' });
    gsap.from(split.lines, {
      yPercent: 110,
      duration,
      ease,
      stagger: 0.08,
      onComplete: () => {
        split.revert();
      }
    });
  }

  /**
   * Shows the pause button while motion is allowed and wires it to the effects.
   *
   * @param toggle The button, whose `data-label-pause` and `data-label-play` hold its labels
   * @param effects The effects it holds and releases
   */
  #bindToggle(toggle: HTMLButtonElement, effects: AmbientEffect[]): () => void {
    let paused = false;
    const apply = (): void => {
      const { labelPause = '', labelPlay = '' } = toggle.dataset;
      toggle.textContent = paused ? labelPlay : labelPause;
      for (const effect of effects) effect.setPaused(paused);
    };
    const flip = (): void => {
      paused = !paused;
      apply();
    };
    const matchMedia = gsap.matchMedia();
    matchMedia.add(pageMotionService.allowedQuery, () => {
      toggle.hidden = false;
      apply();
      toggle.addEventListener('click', flip);
      return () => {
        toggle.hidden = true;
        toggle.removeEventListener('click', flip);
      };
    });
    return () => {
      matchMedia.revert();
    };
  }
}

const homeHeroService = new HomeHeroService();
export default homeHeroService;
