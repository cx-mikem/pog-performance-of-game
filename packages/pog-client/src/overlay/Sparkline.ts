import type { SampleRing } from "../core/RingBuffer";
import { domOverlayColor } from "./overlayTokens";

export interface SparklineOptions {
  width: number;
  height: number;
  stroke?: string;
  fill?: string;
  /** Bottom of the scale. Default: the lowest sample. */
  min?: number;
}

export class Sparkline {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  constructor(private readonly opts: SparklineOptions) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas = document.createElement("canvas");
    this.canvas.width = opts.width * dpr;
    this.canvas.height = opts.height * dpr;
    this.canvas.style.cssText = `width: ${opts.width}px; height: ${opts.height}px; display: block;`;
    this.ctx = this.canvas.getContext("2d");
    this.ctx?.scale(dpr, dpr);
  }

  /** `max`: top of the scale. Default: the highest sample. */
  draw(samples: SampleRing, max?: number): void {
    const { ctx } = this, { width: w, height: h } = this.opts;
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    const n = samples.size;
    if (n < 2) return;

    let lo = this.opts.min ?? Infinity, hi = max ?? -Infinity;
    for (let i = 0; i < n; i++) {
      const v = samples.valueAt(i);
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (lo === hi) { lo -= 1; hi += 1; }

    const xStep = w / (n - 1);
    const y = (v: number): number => h - 1 - ((v - lo) / (hi - lo)) * (h - 2);
    ctx.beginPath();
    ctx.moveTo(0, y(samples.valueAt(0)));
    for (let i = 1; i < n; i++) ctx.lineTo(i * xStep, y(samples.valueAt(i)));
    ctx.lineWidth = 1;
    ctx.strokeStyle = this.opts.stroke ?? domOverlayColor.accent;
    ctx.stroke();
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = this.opts.fill ?? domOverlayColor.sparkFill;
    ctx.fill();
  }
}
