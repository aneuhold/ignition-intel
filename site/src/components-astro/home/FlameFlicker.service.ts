import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import motionTokensService from '$util/motion/MotionTokens.service';
import pageMotionService from '$util/motion/PageMotion.service';
import type { AmbientEffect } from './AmbientEffect';

/**
 * A slow flicker on a flame: it stretches and leans a little from its base while its glow
 * breathes. Transforms and opacity only, so it stays on the compositor. Pauses while off
 * screen; skipped under reduced motion.
 */
class FlameFlickerService {
  /**
   * Starts the flicker once the cue settles.
   *
   * @param flame The flame to move
   * @param glow The glow behind it
   * @param cue Settles when the flame is in place
   */
  attach(flame: HTMLElement, glow: HTMLElement, cue: Promise<void>): AmbientEffect {
    let attached = true;
    let paused = false;
    let onScreen = true;
    let flicker: gsap.core.Timeline | undefined;
    const matchMedia = gsap.matchMedia();
    const sync = (): void => {
      flicker?.paused(paused || !onScreen);
    };

    void (async () => {
      await cue;
      if (!attached) return;
      matchMedia.add(pageMotionService.allowedQuery, () => {
        const cinema = motionTokensService.duration('cinema');
        flicker = gsap
          .timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } })
          .fromTo(
            flame,
            { scaleY: 1, skewX: -0.6, transformOrigin: '50% 100%' },
            { scaleY: 1.02, skewX: 0.6, duration: cinema * 1.5 }
          )
          .fromTo(glow, { opacity: 0.75 }, { opacity: 1, duration: cinema }, 0);
        sync();
        ScrollTrigger.create({
          trigger: flame,
          start: 'top bottom',
          end: 'bottom top',
          onToggle: ({ isActive }) => {
            onScreen = isActive;
            sync();
          }
        });
        return () => {
          flicker = undefined;
        };
      });
    })();

    return {
      setPaused: (value) => {
        paused = value;
        sync();
      },
      detach: () => {
        attached = false;
        matchMedia.revert();
      }
    };
  }
}

const flameFlickerService = new FlameFlickerService();
export default flameFlickerService;
