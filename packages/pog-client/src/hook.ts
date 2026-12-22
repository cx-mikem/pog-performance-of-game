import type Phaser from "phaser";
import { attachColyseus, type ColyseusRoomLike } from "./adapters/ColyseusAdapter";
import { Pog, type PogOptions } from "./core/Pog";
import type { PogHook } from "./hookTypes";
import { attachPhaser } from "./phaser/attachPhaser";
import { attachThree } from "./three/attachThree";

// The development half of `performance-of-game/hook`. Production builds get `hook-off.ts`.

let core: Pog | null = null;
let current: { room: ColyseusRoomLike; detach: (() => void) | null } | null = null;
const waiting: Array<(pog: Pog) => void> = [];
/** What has been handed over, so giving the same thing twice does not count it twice. */
const attached = new Map<object, () => void>();

/** A room can come first, so what needs a `Pog` waits for the renderer or game, which brings the options. */
function start(opts: PogOptions): Pog {
  if (core) return core;
  core = new Pog(opts).start();
  if (current) current.detach = attachColyseus(current.room, core);
  for (const use of waiting.splice(0)) use(core);
  return core;
}

function once(thing: object, attach: () => () => void): () => void {
  const known = attached.get(thing);
  if (known) return known;
  const detach = attach();
  const undo = (): void => {
    if (!attached.delete(thing)) return;
    detach();
  };
  attached.set(thing, undo);
  return undo;
}

export const pog: PogHook = {
  renderer: (renderer, { label, sceneName, sceneSampleMs, frameLoop, ...opts } = {}) => once(renderer, () => {
    const tracker = attachThree(start(opts), renderer, { label, sceneName, sceneSampleMs, frameLoop });
    return () => tracker.detach();
  }),

  game: (game, { drawCalls, ...opts } = {}) =>
    once(game, () => attachPhaser(start(opts), game as unknown as Phaser.Game, { drawCalls })),

  room(room) {
    if (current?.room !== room) {
      current?.detach?.();
      current = { room, detach: core && attachColyseus(room, core) };
    }
    return () => {
      if (current?.room !== room) return;
      current.detach?.();
      current = null;
    };
  },

  ready(use) {
    if (core) use(core);
    else waiting.push(use);
  },
};
