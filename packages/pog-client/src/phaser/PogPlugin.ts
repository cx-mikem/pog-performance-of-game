import Phaser from "phaser";
import { Pog, type PogOptions } from "../core/Pog";
import type { PogSink, SeriesOptions, SessionExport, TransportDirection } from "../core/Telemetry";
import { PhaserSceneInspector } from "./PhaserSceneInspector";

export interface PhaserPogOptions extends PogOptions {
  /** Track every scene as it starts. */
  autoAttachScenes?: boolean;
  /** Count draw calls per scene. On WebGL this wraps the context's draw functions. */
  drawCalls?: boolean;
}

/** POG as a Phaser global plugin: a `Pog` fed by the game's own scenes. */
export class PogPlugin extends Phaser.Plugins.BasePlugin implements PogSink {
  /** The engine-independent half. Exists once Phaser has called `init`. */
  core!: Pog<PhaserSceneInspector>;

  constructor(pluginManager: Phaser.Plugins.PluginManager) {
    super(pluginManager);
  }

  /** Phaser passes the plugin entry's `data` here, not to the constructor. */
  init(data?: PhaserPogOptions | null): void {
    const { autoAttachScenes = true, drawCalls = true, ...opts } = data ?? {};
    this.core = new Pog(opts, (bucketMs) => new PhaserSceneInspector(bucketMs, drawCalls)).start();
    this.core.onDestroy(() => this.core.scenes.detachAll());
    if (autoAttachScenes) this.installSceneAutoAttach();
  }

  destroy(): void {
    this.core.destroy();
    super.destroy();
  }

  get globals() { return this.core.globals; }
  get entities() { return this.core.entities; }
  get objects() { return this.core.objects; }
  get sprites() { return this.core.objects; }
  get scenes() { return this.core.scenes; }
  get culling() { return this.core.culling; }
  get server() { return this.core.server; }
  get isVisible() { return this.core.isVisible; }
  get messages() { return this.core.messages; }
  get events() { return this.core.events; }

  track(name: string, value: number, opts?: SeriesOptions): void { this.core.track(name, value, opts); }
  trackBytes(dir: TransportDirection, bytes: number): void { this.core.trackBytes(dir, bytes); }
  countMessage(dir: TransportDirection, channel: string | number): void { this.core.countMessage(dir, channel); }
  recordMessage(dir: TransportDirection, channel: string, bytes: number, payload?: unknown): void {
    this.core.recordMessage(dir, channel, bytes, payload);
  }
  markEvent(type: string, data?: Record<string, unknown>): void { this.core.markEvent(type, data); }
  show(): void { this.core.show(); }
  hide(): void { this.core.hide(); }
  toggle(): void { this.core.toggle(); }
  exportSession(): SessionExport { return this.core.exportSession(); }
  downloadSession(filename?: string): void { this.core.downloadSession(filename); }

  /**
   * Phaser announces a scene's start only on that scene's own emitter, and does
   * not announce `game.scene.add()` at all. So each frame looks for scenes not
   * seen yet, and listens to each one for its later restarts.
   */
  private installSceneAutoAttach(): void {
    const { game } = this.pluginManager;
    const seen = new Map<Phaser.Scene, () => void>();
    const scan = (): void => {
      for (const scene of game.scene.scenes) {
        if (seen.has(scene)) continue;
        const attach = (): void => { this.core.scenes.attach(scene); };
        seen.set(scene, attach);
        scene.events.on(Phaser.Scenes.Events.START, attach);
        scene.events.once(Phaser.Scenes.Events.DESTROY, () => seen.delete(scene));
        if (scene.sys.isActive()) attach();
      }
    };
    game.events.on(Phaser.Core.Events.PRE_STEP, scan);
    this.core.onDestroy(() => {
      game.events.off(Phaser.Core.Events.PRE_STEP, scan);
      seen.forEach((attach, scene) => scene.events.off(Phaser.Scenes.Events.START, attach));
    });
  }
}

/** Add POG to a game config as a global plugin, reachable as `this.pog` in every scene. */
export function registerPog(
  config: Phaser.Types.Core.GameConfig,
  opts?: PhaserPogOptions,
): Phaser.Types.Core.GameConfig {
  const plugin = { key: "POG", plugin: PogPlugin, start: true, mapping: "pog", data: opts };
  // Phaser reads an array here as the list of default plugins.
  const plugins = (Array.isArray(config.plugins) ? { default: config.plugins } : config.plugins) as
    Phaser.Types.Core.PluginObject | undefined;
  return { ...config, plugins: { ...plugins, global: [...(plugins?.global ?? []), plugin] } };
}
