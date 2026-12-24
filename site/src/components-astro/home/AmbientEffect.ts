/**
 * A decorative animation that runs for as long as it is on screen and can be paused.
 */
export interface AmbientEffect {
  /**
   * Holds the animation on its current frame, or lets it run again.
   *
   * @param paused Whether the animation is held
   */
  setPaused: (paused: boolean) => void;
  /** Stops the animation and reverts everything it changed. */
  detach: () => void;
}
