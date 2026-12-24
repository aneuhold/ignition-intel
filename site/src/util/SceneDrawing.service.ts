import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import motionService from './Motion.service';

/**
 * Line-drawing entrances, declared in markup with data attributes. Each plays once, when its
 * element scrolls into view:
 *
 * - `[data-draw]` on an SVG: each `[data-draw-step]` child draws in turn. Strokes draw with
 *   DrawSVG; `text` and `[data-draw-fade]` appear as their step finishes.
 * - `[data-frame]`: its `[data-edge]` hairlines (`top`, `right`, `bottom`, `left`) extend
 *   around the box like a pen tracing it.
 * - `[data-leader]`: a hairline extends from the side named by the attribute value (`left`,
 *   `right`, `top`, or `bottom`).
 * - `[data-wipe]`: a surface is uncovered toward the direction named by the attribute value
 *   (`right`, `up`, or `down`).
 * - `[data-stamp]`: a rubber stamp presses onto the page.
 *
 * Everything is gated on reduced motion, so content is in its final state without it.
 */
class SceneDrawingService {
  /** Stroked SVG shapes that DrawSVG can draw. */
  static readonly #STROKES = 'path, line, polyline, polygon, rect, circle, ellipse';

  /** Where an element must be in the viewport before it draws. */
  static readonly #START = 'top 85%';

  /**
   * Keeps triggers active to the end of the page, so content already scrolled past
   * (e.g. after a back navigation) still draws instead of staying hidden.
   */
  static readonly #END = 'max';

  /** Transform origin for each edge of a frame, so each edge draws clockwise. */
  static readonly #EDGE_ORIGINS: Record<string, string> = {
    top: 'left center',
    right: 'center top',
    bottom: 'right center',
    left: 'center bottom'
  };

  /** Clip that hides a surface before it is uncovered toward each direction. */
  static readonly #WIPE_CLIPS: Record<string, string> = {
    right: 'inset(-2rem 100% -2rem -2rem)',
    up: 'inset(100% -2rem -2rem -2rem)',
    down: 'inset(-2rem -2rem 100% -2rem)'
  };

  /** Clip that shows a whole surface, with room around it for a shadow. */
  static readonly #OPEN_CLIP = 'inset(-2rem -2rem -2rem -2rem)';

  /**
   * Starts every drawing entrance inside `root` and returns the cleanup that reverts them.
   *
   * @param root Element to search for drawing targets
   */
  attach(root: HTMLElement): () => void {
    const { draw, glide, snap, draft } = motionService.tokens();
    const context = gsap.context(() => {
      gsap.matchMedia().add(motionService.allowedQuery, () => {
        for (const svg of gsap.utils.toArray<SVGSVGElement>('[data-draw]')) {
          this.#drawSvg(svg, draw, draft);
        }
        this.#drawFrames(glide, draft);
        this.#drawLeaders(draw, draft);
        this.#wipe(draw, draft);
        this.#pressStamps(snap);
      });
    }, root);
    return () => {
      context.revert();
    };
  }

  /**
   * Splits an SVG group into the strokes DrawSVG draws and the parts that appear whole:
   * `text`, anything inside `[data-draw-fade]`, and dashed strokes (DrawSVG draws with
   * `stroke-dasharray`, which would replace their dash pattern).
   *
   * @param group SVG group to split
   */
  partsOf(group: SVGElement): { strokes: SVGElement[]; fades: SVGElement[] } {
    const strokes: SVGElement[] = [];
    const fades: SVGElement[] = [...group.querySelectorAll<SVGElement>('text, [data-draw-fade]')];
    for (const shape of group.querySelectorAll<SVGElement>(SceneDrawingService.#STROKES)) {
      if (shape.closest('[data-draw-fade]')) continue;
      (shape.hasAttribute('stroke-dasharray') ? fades : strokes).push(shape);
    }
    return { strokes, fades };
  }

  /**
   * Tween settings that uncover a surface from fully clipped, for `gsap.from()`-style use via
   * `gsap.fromTo(element, from, to)`.
   *
   * @param direction Direction the surface is uncovered toward: `right`, `up`, or `down`
   */
  wipeClips(direction: string): { from: gsap.TweenVars; to: gsap.TweenVars } {
    return {
      from: {
        clipPath:
          SceneDrawingService.#WIPE_CLIPS[direction] ?? SceneDrawingService.#WIPE_CLIPS.right
      },
      to: { clipPath: SceneDrawingService.#OPEN_CLIP, clearProps: 'clipPath' }
    };
  }

  /**
   * ScrollTrigger settings shared by every one-time entrance.
   *
   * @param trigger Element whose position starts the entrance
   */
  #onEntry(trigger: Element): ScrollTrigger.Vars {
    return {
      trigger,
      start: SceneDrawingService.#START,
      end: SceneDrawingService.#END,
      once: true
    };
  }

  /**
   * Builds a step-by-step line-drawing timeline for one SVG, played once on entry.
   *
   * @param svg The SVG holding `[data-draw-step]` groups
   * @param duration Seconds each step's strokes take to draw
   * @param ease Ease for the strokes
   */
  #drawSvg(svg: SVGSVGElement, duration: number, ease: string): void {
    const timeline = gsap.timeline({ defaults: { ease }, scrollTrigger: this.#onEntry(svg) });
    for (const [index, step] of [
      ...svg.querySelectorAll<SVGElement>('[data-draw-step]')
    ].entries()) {
      const at = index === 0 ? 0 : '-=75%';
      const { strokes, fades } = this.partsOf(step);
      if (strokes.length > 0) {
        timeline.from(strokes, { drawSVG: 0, duration, stagger: duration * 0.08 }, at);
      }
      if (fades.length > 0) {
        timeline.from(
          fades,
          { opacity: 0, duration: duration * 0.5, stagger: duration * 0.05 },
          strokes.length > 0 ? '<+=40%' : at
        );
      }
    }
  }

  /**
   * Draws the edges of every `[data-frame]` as it enters, batched so a row of frames
   * draws together with a short stagger.
   *
   * @param duration Seconds each edge takes
   * @param ease Ease for the edges
   */
  #drawFrames(duration: number, ease: string): void {
    const frames = gsap.utils.toArray<HTMLElement>('[data-frame]');
    if (frames.length === 0) return;
    for (const edge of gsap.utils.toArray<HTMLElement>('[data-edge]')) {
      const side = edge.dataset.edge ?? 'top';
      const horizontal = side === 'top' || side === 'bottom';
      gsap.set(edge, {
        transformOrigin: SceneDrawingService.#EDGE_ORIGINS[side],
        [horizontal ? 'scaleX' : 'scaleY']: 0
      });
    }
    ScrollTrigger.batch(frames, {
      start: SceneDrawingService.#START,
      end: SceneDrawingService.#END,
      once: true,
      onEnter: (batch) => {
        for (const [index, frame] of batch.entries()) {
          const edges = ['top', 'right', 'bottom', 'left'].flatMap(
            (side) => frame.querySelector<HTMLElement>(`:scope > [data-edge="${side}"]`) ?? []
          );
          gsap.to(edges, {
            scaleX: 1,
            scaleY: 1,
            duration,
            ease,
            stagger: duration * 0.7,
            delay: index * duration * 0.4
          });
        }
      }
    });
  }

  /**
   * Extends every `[data-leader]` hairline from its anchored side as it enters.
   *
   * @param duration Seconds the leader takes to extend
   * @param ease Ease for the leader
   */
  #drawLeaders(duration: number, ease: string): void {
    for (const leader of gsap.utils.toArray<HTMLElement>('[data-leader]')) {
      const side = leader.dataset.leader ?? 'left';
      const vertical = side === 'top' || side === 'bottom';
      gsap.from(leader, {
        [vertical ? 'scaleY' : 'scaleX']: 0,
        transformOrigin: vertical ? `center ${side}` : `${side} center`,
        duration,
        ease,
        scrollTrigger: this.#onEntry(leader)
      });
    }
  }

  /**
   * Uncovers every `[data-wipe]` surface as it enters.
   *
   * @param duration Seconds the surface takes to uncover
   * @param ease Ease for the wipe
   */
  #wipe(duration: number, ease: string): void {
    for (const surface of gsap.utils.toArray<HTMLElement>('[data-wipe]')) {
      const { from, to } = this.wipeClips(surface.dataset.wipe ?? 'right');
      gsap.fromTo(surface, from, {
        ...to,
        duration,
        ease,
        // A clipped element still has its layout box, so its parent is only needed as the
        // trigger to keep the measurement independent of the clip.
        scrollTrigger: this.#onEntry(surface.parentElement ?? surface)
      });
    }
  }

  /**
   * Presses every `[data-stamp]` onto its surface with a short overshoot.
   *
   * @param duration Seconds the press takes
   */
  #pressStamps(duration: number): void {
    for (const stamp of gsap.utils.toArray<HTMLElement>('[data-stamp]')) {
      gsap.from(stamp, {
        autoAlpha: 0,
        scale: 2.4,
        duration: duration * 2,
        ease: 'back.out(2.5)',
        scrollTrigger: { ...this.#onEntry(stamp), start: 'top 70%' }
      });
    }
  }
}

const sceneDrawingService = new SceneDrawingService();
export default sceneDrawingService;
