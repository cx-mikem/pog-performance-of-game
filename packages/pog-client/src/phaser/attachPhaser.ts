import type Phaser from "phaser";
import type { Pog } from "../core/Pog";
import { phaserDrawnGroups } from "./drawnGroups";
import { GameEvents, SceneEvents } from "./events";
import { trackScene, type PhaserTrackedScene } from "./PhaserSceneInspector";

const DRAWN_SAMPLE_MS = 1000;

export interface AttachPhaserOptions {
  /** Count draw calls per scene. On WebGL this wraps the context's draw functions. */
  drawCalls?: boolean;
}

/**
 * Feed POG from a Phaser game, before or after it has started. Every scene is
 * tracked as it starts. Returns the undo.
 *
 * Phaser announces a scene's start only on that scene's own emitter, and does
 * not announce `game.scene.add()` at all. So each frame looks for scenes not
 * seen yet, and listens to each one for its later restarts.
 */
export function attachPhaser(pog: Pog<any>, game: Phaser.Game, opts: AttachPhaserOptions = {}): () => void {
  const { drawCalls = true } = opts;
  const starters = new Map<Phaser.Scene, () => void>();
  const rows = new Set<PhaserTrackedScene>();
  let lastDrawn = -Infinity;
  const sampleDrawn = (now: number): void => {
    if (!pog.isVisible || now - lastDrawn < DRAWN_SAMPLE_MS) return;
    lastDrawn = now;
    rows.forEach((row) => { pog.objects.drawn.sample(row.key, row.active ? phaserDrawnGroups(row.scene) : []); });
  };
  const scan = (): void => {
    sampleDrawn(performance.now());
    for (const scene of game.scene.scenes) {
      if (starters.has(scene)) continue;
      const attach = (): void => { rows.add(trackScene(pog.scenes, scene, drawCalls)); };
      starters.set(scene, attach);
      scene.events.on(SceneEvents.START, attach);
      scene.events.once(SceneEvents.DESTROY, () => starters.delete(scene));
      if (scene.sys.isActive()) attach();
    }
  };
  game.events.on(GameEvents.PRE_STEP, scan);
  return () => {
    game.events.off(GameEvents.PRE_STEP, scan);
    starters.forEach((attach, scene) => scene.events.off(SceneEvents.START, attach));
    rows.forEach((row) => row.stop());
  };
}
