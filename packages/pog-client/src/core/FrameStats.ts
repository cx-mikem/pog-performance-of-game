import type { MetricsRegistry } from "./MetricsRegistry";

const FPS_WINDOW_MS = 500;

/**
 * The frame-rate series, computed the same way for every engine:
 *  - `frameMs`: mean frame time of the bucket.
 *  - `frameMsWorst`: longest single frame of the bucket. A 100 ms bucket holds
 *    several frames, so without this a one-frame hitch would not show.
 *  - `fps`: frames counted over half a second.
 */
export class FrameStats {
  private frames = 0;
  private elapsed = 0;

  constructor(private readonly metrics: MetricsRegistry) {}

  frame(dtMs: number): void {
    if (!(dtMs > 0)) return;
    this.metrics.record("frameMs", dtMs, "ms", "mean");
    this.metrics.record("frameMsWorst", dtMs, "ms", "max");
    this.frames++;
    this.elapsed += dtMs;
    if (this.elapsed >= FPS_WINDOW_MS) {
      this.metrics.record("fps", (this.frames * 1000) / this.elapsed, "fps");
      this.frames = 0;
      this.elapsed = 0;
    }
  }
}
