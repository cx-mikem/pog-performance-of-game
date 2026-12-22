import type { PogHook } from "./hookTypes";

// What `performance-of-game/hook` is unless a bundler says it builds for development. Import nothing here that has
// code: this file is what players download.

const nothing = (): void => {};
const off = (): (() => void) => nothing;

export const pog: PogHook = { renderer: off, game: off, room: off, ready: nothing };
