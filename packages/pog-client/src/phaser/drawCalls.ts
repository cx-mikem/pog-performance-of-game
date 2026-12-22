import type Phaser from "phaser";
import { patchMethod } from "../core/patch";
import type { TrackedScene } from "../inspectors/SceneInspector";
import { GameEvents, SceneEvents } from "./events";

const GL_DRAWS = ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"] as const;

type GlDraws = Record<(typeof GL_DRAWS)[number], (...args: number[]) => void>;

interface SceneDraws {
  calls: number;
  rendered: boolean;
}

/**
 * Counts the draw calls of one game and splits them by scene. On WebGL the
 * context's draw functions are wrapped (they pass straight through): Phaser 3
 * and 4 both end there, and neither has a counter of its own. The Canvas
 * renderer does have one, `drawCount`.
 *
 * A scene owns every draw until the next scene starts or the frame ends, not
 * until its RENDER event: Phaser 3 often flushes its batch after that. When two
 * scenes share one batch, the draw belongs to the scene that was on when it was
 * sent. The sum over the scenes is always the frame's true count.
 */
class DrawCounter {
  private readonly scenes = new Map<TrackedScene, SceneDraws>();
  private readonly restore: Array<() => void> = [];
  private owner: SceneDraws | null = null;
  private mark = 0;
  private glCalls = 0;
  private readonly count: () => number;

  constructor(private readonly game: Phaser.Game) {
    const renderer = game.renderer as unknown as { gl?: Partial<GlDraws>; drawCount?: number };
    const gl = renderer.gl;
    if (gl) {
      this.count = () => this.glCalls;
      for (const name of GL_DRAWS) {
        if (typeof gl[name] !== "function") continue;
        this.restore.push(patchMethod(gl as GlDraws, name, (draw, isActive) => (...args) => {
          if (isActive()) this.glCalls++;
          draw.apply(gl, args);
        }));
      }
    } else {
      this.count = () => renderer.drawCount ?? 0;
    }
    game.events.on(GameEvents.POST_RENDER, this.endFrame, this);
  }

  add(scene: Phaser.Scene, tracked: TrackedScene): () => void {
    const draws: SceneDraws = { calls: 0, rendered: false };
    this.scenes.set(tracked, draws);
    const begin = (): void => {
      this.close();
      this.owner = draws;
      this.mark = this.count();
      draws.rendered = true;
    };
    const { PRE_RENDER } = SceneEvents;
    scene.events.on(PRE_RENDER, begin);
    return () => {
      if (this.scenes.get(tracked) !== draws) return;
      scene.events.off(PRE_RENDER, begin);
      this.scenes.delete(tracked);
      if (this.scenes.size === 0) this.dispose();
    };
  }

  has(tracked: TrackedScene): boolean {
    return this.scenes.has(tracked);
  }

  private close(): void {
    if (this.owner) this.owner.calls += this.count() - this.mark;
    this.owner = null;
  }

  private endFrame(): void {
    this.close();
    this.scenes.forEach((draws, tracked) => {
      if (draws.rendered) tracked.recordDrawCalls(draws.calls);
      draws.calls = 0;
      draws.rendered = false;
    });
  }

  private dispose(): void {
    this.game.events.off(GameEvents.POST_RENDER, this.endFrame, this);
    for (const fn of this.restore) fn();
    counters.delete(this.game);
  }
}

const counters = new WeakMap<Phaser.Game, DrawCounter>();

/**
 * Record `drawCalls` for a scene. The plugin does this for every scene unless
 * `drawCalls: false`; call it yourself to instrument only some. Returns the undo.
 */
export function instrumentDrawCalls(scene: Phaser.Scene, tracked: TrackedScene): () => void {
  const game = scene.game;
  if (!game.renderer) return () => {};
  let counter = counters.get(game);
  if (!counter) {
    counter = new DrawCounter(game);
    counters.set(game, counter);
  }
  return counter.has(tracked) ? () => {} : counter.add(scene, tracked);
}
