import type { ColyseusRoomLike } from "./adapters/ColyseusAdapter";
import type { Pog, PogOptions } from "./core/Pog";
import type { ThreePogOptions } from "./three/attachThree";
import type { ThreeRendererLike } from "./three/types";

/** The parts of a `Phaser.Game` that POG uses. Not Phaser's own type: a Three.js game does not have it. */
export interface PhaserGameLike {
  readonly scene: { scenes: any[] };
  readonly events: { on(event: string, fn: () => void): unknown; off(event: string, fn: () => void): unknown };
}

/**
 * Hand POG the things it needs, where your game creates them. Call these from
 * anywhere and in any order. Each returns a function that takes the thing back.
 *
 * In a production build every one of them is an empty function.
 */
export interface PogHook {
  /** A Three.js renderer. The first `renderer` or `game` call also sets the window's options (`title`, `hotkey`). */
  renderer(renderer: ThreeRendererLike, opts?: ThreePogOptions & PogOptions): () => void;
  /** A Phaser game, running or not. */
  game(game: PhaserGameLike, opts?: { drawCalls?: boolean } & PogOptions): () => void;
  /** The Colyseus room the player is in. A new room replaces the last one. */
  room(room: ColyseusRoomLike): () => void;
  /** Everything else POG can do: `use` gets the `Pog` once there is one, and is never called in production. */
  ready(use: (pog: Pog) => void): void;
}
