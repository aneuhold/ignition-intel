import { gsap } from 'gsap';

/** One rising ember in the field. */
interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Drawn sprite size in CSS pixels; the bright core is about a fifth of it. */
  size: number;
  age: number;
  life: number;
  /** Index into the sprite list (gold or rust). */
  sprite: number;
  phase: number;
  sway: number;
  /** Where the ember comes to rest, in the coordinates of the drawing's SVG. */
  rest: DOMPoint;
  /** Share of the settling scroll that passes before this ember starts to move, 0 to 1. */
  wait: number;
}

/** Pointer position in the viewport, or null when it's elsewhere. */
type PointerPosition = { x: number; y: number } | null;

/**
 * How far the embers have handed over to the drawing. Whoever owns the scroll position
 * changes these values; the field reads them on every frame.
 */
export interface EmberHandOff {
  /** 0 while embers drift freely, 1 once each one rests on a line of the drawing. */
  settle: number;
  /** Opacity the field has risen to as it starts, 0 to 1. */
  risen: number;
  /** Share of the field still showing as the drawing takes over, 1 to 0. */
  remaining: number;
}

/**
 * Rising gold and rust embers on a canvas fixed to the viewport. Embers drift away from a
 * nearby pointer, and settle onto the lines of an SVG drawing as {@link EmberHandOff} advances.
 * The simulation runs on `gsap.ticker` and only while the field is visible.
 */
class EmberFieldService {
  static readonly #MAX_EMBERS = 110;

  /** Canvas area, in CSS pixels squared, per ember before the cap applies. */
  static readonly #AREA_PER_EMBER = 11000;

  static readonly #MAX_PIXEL_RATIO = 1.5;

  /** Radius around the pointer, in CSS pixels, that pushes embers away. */
  static readonly #POINTER_RADIUS = 140;

  static readonly #POINTER_FORCE = 220;

  /** Resolution of each pre-rendered glow sprite. */
  static readonly #SPRITE_SIZE = 64;

  /** Share of embers drawn in gold; the rest are rust. */
  static readonly #GOLD_SHARE = 0.7;

  /** Longest share of the settling scroll an ember waits before it starts to move. */
  static readonly #MAX_WAIT = 0.4;

  /** Drawn size, in CSS pixels, of an ember at rest on a line. */
  static readonly #REST_SIZE = 9;

  /**
   * Runs the field and returns the function that stops it.
   *
   * @param canvas Canvas fixed over the viewport
   * @param lines Paths of the drawing the embers settle onto
   * @param handOff Live hand-off values, read on every frame
   */
  run(canvas: HTMLCanvasElement, lines: SVGPathElement[], handOff: EmberHandOff): () => void {
    const ctx = canvas.getContext('2d');
    const drawing = lines[0]?.ownerSVGElement;
    if (!ctx || !drawing) return () => undefined;

    const styles = getComputedStyle(document.documentElement);
    const core = styles.getPropertyValue('--color-foreground').trim();
    const sprites = [
      this.#sprite(core, styles.getPropertyValue('--color-primary').trim()),
      this.#sprite(core, styles.getPropertyValue('--color-accent').trim())
    ];
    let width = 0;
    let height = 0;
    let embers: Ember[] = [];
    let pointer: PointerPosition = null;
    let blank = true;

    const resize = (): void => {
      const ratio = Math.min(window.devicePixelRatio || 1, EmberFieldService.#MAX_PIXEL_RATIO);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(
        EmberFieldService.#MAX_EMBERS,
        Math.round((width * height) / EmberFieldService.#AREA_PER_EMBER)
      );
      embers = this.#restPoints(lines, count).map((rest) =>
        this.#spawn(
          {
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            size: 0,
            age: 0,
            life: 1,
            sprite: 0,
            phase: 0,
            sway: 0,
            rest,
            wait: Math.random() * EmberFieldService.#MAX_WAIT
          },
          width,
          height,
          true
        )
      );
    };

    const tick = (time: number, deltaMs: number): void => {
      const opacity = handOff.risen * handOff.remaining;
      if (opacity <= 0) {
        if (!blank) ctx.clearRect(0, 0, width, height);
        blank = true;
        return;
      }
      blank = false;
      const dt = Math.min(deltaMs, 50) / 1000;
      const toScreen = handOff.settle > 0 ? drawing.getScreenCTM() : null;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (const ember of embers) {
        this.#drift(ember, time, dt, pointer);
        if (ember.age >= ember.life || ember.y < -ember.size) {
          this.#spawn(ember, width, height, false);
        }
        const progress = ember.age / ember.life;
        const fade = progress < 0.15 ? progress / 0.15 : (1 - progress) / 0.85;
        const flicker = 0.75 + 0.25 * Math.sin(time * 9 + ember.phase * 3);
        const drifting = Math.max(0, fade * flicker * 0.9);

        const settled = toScreen ? this.#settled(ember, handOff.settle) : 0;
        const rest = toScreen ? ember.rest.matrixTransform(toScreen) : ember;
        const x = gsap.utils.interpolate(ember.x, rest.x, settled);
        const y = gsap.utils.interpolate(ember.y, rest.y, settled);
        const size = gsap.utils.interpolate(ember.size, EmberFieldService.#REST_SIZE, settled);
        ctx.globalAlpha = gsap.utils.interpolate(drifting, 1, settled) * opacity;
        ctx.drawImage(sprites[ember.sprite], x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };

    const move = (event: PointerEvent): void => {
      if (event.pointerType !== 'touch') pointer = { x: event.clientX, y: event.clientY };
    };
    const leave = (): void => {
      pointer = null;
    };
    const sizing = new ResizeObserver(resize);

    resize();
    sizing.observe(canvas);
    gsap.ticker.add(tick);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);

    return () => {
      gsap.ticker.remove(tick);
      sizing.disconnect();
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      ctx.clearRect(0, 0, width, height);
    };
  }

  /**
   * Moves an ember one frame along its drift.
   *
   * @param ember The ember to move in place
   * @param time Seconds since the ticker started
   * @param dt Seconds since the last frame
   * @param pointer Where the pointer is
   */
  #drift(ember: Ember, time: number, dt: number, pointer: PointerPosition): void {
    ember.age += dt;
    if (pointer) {
      const dx = ember.x - pointer.x;
      const dy = ember.y - pointer.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < EmberFieldService.#POINTER_RADIUS) {
        const push =
          (1 - distance / EmberFieldService.#POINTER_RADIUS) *
          EmberFieldService.#POINTER_FORCE *
          dt;
        ember.vx += (dx / distance) * push;
        ember.vy += (dy / distance) * push * 0.5;
      }
    }
    ember.vx *= Math.pow(0.4, dt);
    ember.x += (ember.vx + Math.cos(time * 1.3 + ember.phase) * ember.sway) * dt;
    ember.y += ember.vy * dt;
  }

  /**
   * How far one ember has moved toward its resting place, eased, from 0 to 1.
   *
   * @param ember The ember
   * @param settle Progress of the whole field
   */
  #settled(ember: Ember, settle: number): number {
    const local = gsap.utils.clamp(0, 1, (settle - ember.wait) / (1 - EmberFieldService.#MAX_WAIT));
    return local * local * (3 - 2 * local);
  }

  /**
   * Spreads points evenly along a set of paths.
   *
   * @param lines Paths to follow
   * @param count How many points to place
   */
  #restPoints(lines: SVGPathElement[], count: number): DOMPoint[] {
    const lengths = lines.map((line) => line.getTotalLength());
    const spacing = lengths.reduce((sum, length) => sum + length, 0) / count;
    const points: DOMPoint[] = [];
    let offset = spacing / 2;
    for (const [index, line] of lines.entries()) {
      while (offset < lengths[index]) {
        points.push(line.getPointAtLength(offset));
        offset += spacing;
      }
      offset -= lengths[index];
    }
    return points;
  }

  /**
   * Resets an ember to a fresh start. Initial embers are scattered through
   * the field and part-way through their lives so the first frame isn't empty.
   *
   * @param ember The ember to reset in place
   * @param width Field width in CSS pixels
   * @param height Field height in CSS pixels
   * @param initial Whether this is the first fill of the field
   */
  #spawn(ember: Ember, width: number, height: number, initial: boolean): Ember {
    ember.x = Math.random() * width;
    ember.y = initial ? height * (0.3 + Math.random() * 0.7) : height + 10;
    ember.vx = (Math.random() - 0.5) * 12;
    ember.vy = -(18 + Math.random() * 46);
    ember.size = 6 + Math.random() * 16;
    ember.life = 5 + Math.random() * 7;
    ember.age = initial ? Math.random() * ember.life * 0.6 : 0;
    ember.sprite = Math.random() < EmberFieldService.#GOLD_SHARE ? 0 : 1;
    ember.phase = Math.random() * Math.PI * 2;
    ember.sway = 4 + Math.random() * 16;
    return ember;
  }

  /**
   * Pre-renders one soft glow so each frame is a cheap `drawImage` per ember.
   *
   * @param core Hex color of the hot center
   * @param color Hex color of the glow
   */
  #sprite(core: string, color: string): HTMLCanvasElement {
    const size = EmberFieldService.#SPRITE_SIZE;
    const sprite = document.createElement('canvas');
    sprite.width = size;
    sprite.height = size;
    const ctx = sprite.getContext('2d');
    if (!ctx) return sprite;
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, core);
    gradient.addColorStop(0.18, this.#withAlpha(color, 0.95));
    gradient.addColorStop(0.45, this.#withAlpha(color, 0.3));
    gradient.addColorStop(1, this.#withAlpha(color, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return sprite;
  }

  /**
   * Converts a `#rrggbb` color to `rgb(r g b / alpha)`.
   *
   * @param hex A six-digit hex color
   * @param alpha Opacity from 0 to 1
   */
  #withAlpha(hex: string, alpha: number): string {
    const value = Number.parseInt(hex.replace('#', ''), 16);
    return `rgb(${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255} / ${alpha})`;
  }
}

const emberFieldService = new EmberFieldService();
export default emberFieldService;
