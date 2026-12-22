/**
 * Phaser's event names, the same in 3.60+ and 4. Written out so that nothing but
 * the plugin imports Phaser: the hook serves Three.js games that do not have it.
 */
export const GameEvents = { PRE_STEP: "prestep", POST_RENDER: "postrender" } as const;

export const SceneEvents = {
  START: "start",
  PRE_UPDATE: "preupdate",
  POST_UPDATE: "postupdate",
  PRE_RENDER: "prerender",
  RENDER: "render",
  SHUTDOWN: "shutdown",
  DESTROY: "destroy",
} as const;

/** Set by the plugin, which imports Phaser. Without it, only the builds that put Phaser on the global object say. */
export const phaserVersion: { known?: string } = {};
