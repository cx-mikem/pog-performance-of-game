import { CullingInspector } from "../inspectors/CullingInspector";
import { EntityInspector } from "../inspectors/EntityInspector";
import { ObjectInspector } from "../inspectors/ObjectInspector";
import { SceneInspector } from "../inspectors/SceneInspector";
import { ServerInspector } from "../inspectors/ServerInspector";
import { DomOverlay, type PogTab } from "../overlay/DomOverlay";
import { MetricsRegistry } from "./MetricsRegistry";
import { RingBuffer } from "./RingBuffer";
import type {
  MessageRecord, NetEvent, PogSink, SeriesOptions, SessionExport, TransportDirection,
} from "./Telemetry";

export interface PogOptions {
  /** Title shown in the overlay header. */
  title?: string;
  /** `KeyboardEvent.key` that toggles the overlay. */
  hotkey?: string;
  /**
   * `?<urlFlag>=1` starts the overlay visible, and the browser tab remembers it
   * until `?<urlFlag>=0`: a login page often drops the address's parameters.
   * `false` turns the flag off.
   */
  urlFlag?: string | false;
  startVisible?: boolean;
  /** Aggregation window for every series, in ms. */
  bucketMs?: number;
  messageBufferSize?: number;
  eventBufferSize?: number;
  /** Tab selected when the overlay first opens. `"sprites"` is the old name of `"objects"`. */
  defaultTab?: PogTab | "sprites";
}

const DEFAULTS: Required<PogOptions> = {
  title: "POG",
  hotkey: "`",
  urlFlag: "pog_on",
  startVisible: false,
  bucketMs: 100,
  messageBufferSize: 1024,
  eventBufferSize: 512,
  defaultTab: "scenes",
};

/**
 * POG without an engine: the metric stores, the flush loop, the hotkey and the
 * overlay. An engine integration (`../phaser`, `../three`) feeds `scenes` and
 * `culling`; everything else is the same whatever draws the game.
 */
export class Pog<S extends SceneInspector = SceneInspector> implements PogSink {
  readonly globals: MetricsRegistry;
  readonly entities: EntityInspector;
  /** Tracked display objects: Phaser GameObjects or Three.js Object3Ds. */
  readonly objects: ObjectInspector;
  readonly culling: CullingInspector;
  readonly scenes: S;
  /** Fed by `attachColyseus` when the server runs POG-server. */
  readonly server: ServerInspector;
  readonly messages: RingBuffer<MessageRecord>;
  readonly events: RingBuffer<NetEvent>;

  private readonly opts: Required<PogOptions>;
  private readonly startedAt = Date.now();
  private readonly cleanups: Array<() => void> = [];
  /** `msg/<channel>/<dir>` names, built once per channel so counting does not allocate. */
  private readonly messageKeys = { in: new Map<string, string>(), out: new Map<string, string>() };
  private overlay: DomOverlay | null = null;
  private started = false;
  private visible = false;

  constructor(opts: PogOptions = {}, createScenes?: (bucketMs: number) => S) {
    // An option passed as `undefined` means "not given", not "erase the default".
    const given = Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined));
    this.opts = { ...DEFAULTS, ...given };
    const { bucketMs } = this.opts;
    this.globals = new MetricsRegistry(bucketMs);
    this.entities = new EntityInspector(bucketMs);
    this.objects = new ObjectInspector(bucketMs);
    this.culling = new CullingInspector(bucketMs);
    this.server = new ServerInspector(bucketMs);
    this.scenes = createScenes ? createScenes(bucketMs) : (new SceneInspector(bucketMs) as S);
    this.messages = new RingBuffer(this.opts.messageBufferSize);
    this.events = new RingBuffer(this.opts.eventBufferSize);
  }

  /** Old name of `objects`. */
  get sprites(): ObjectInspector {
    return this.objects;
  }

  /** Install the hotkey and the flush loop. Needs a browser. */
  start(): this {
    if (this.started) return this;
    this.started = true;

    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== this.opts.hotkey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName ?? ""))) return;
      this.toggle();
    };
    window.addEventListener("keydown", onKey);
    this.onDestroy(() => window.removeEventListener("keydown", onKey));

    const timer = window.setInterval(() => this.flush(), this.opts.bucketMs);
    this.onDestroy(() => window.clearInterval(timer));

    if (this.opts.startVisible || this.urlFlagOn()) this.show();
    return this;
  }

  /** Calls `use` with this. The hook has the same method, so an example works with either. */
  ready(use: (pog: this) => void): void {
    use(this);
  }

  /** Run `fn` when POG is destroyed. Integrations use it to undo their hooks. */
  onDestroy(fn: () => void): void {
    this.cleanups.push(fn);
  }

  destroy(): void {
    this.hide();
    for (const fn of this.cleanups.splice(0).reverse()) fn();
    this.started = false;
  }

  /** Close every series' open bucket. The flush loop calls it every `bucketMs`. */
  flush(now = performance.now()): void {
    this.objects.sampleAll(now);
    if (this.visible) this.entities.sampleAll(now);
    this.globals.flushAll(now);
    this.entities.flushAll(now);
    this.scenes.flushAll(now);
    this.culling.flushAll(now);
    this.server.metrics.flushAll(now);
  }

  // ── recording ─────────────────────────────────────────────────────────────

  track(name: string, value: number, opts?: SeriesOptions): void {
    this.globals.record(name, value, opts?.unit, opts?.aggregate);
  }

  trackBytes(dir: TransportDirection, bytes: number): void {
    this.globals.record(dir === "in" ? "bytesIn" : "bytesOut", bytes, "B/s", "rate");
  }

  /** Count one message without its size or content. */
  countMessage(dir: TransportDirection, channel: string | number): void {
    const name = String(channel);
    const keys = this.messageKeys[dir];
    let key = keys.get(name);
    if (key === undefined) {
      key = `msg/${name}/${dir}`;
      keys.set(name, key);
    }
    this.globals.record(key, 1, "msg/s", "rate");
  }

  /** Log one message (kept in `messages`, payload included), its bytes and its count. */
  recordMessage(dir: TransportDirection, channel: string, bytes: number, payload?: unknown): void {
    this.messages.push({ t: performance.now(), dir, channel, bytes, payload });
    this.trackBytes(dir, bytes);
    this.countMessage(dir, channel);
  }

  markEvent(type: string, data?: Record<string, unknown>): void {
    this.events.push({ t: performance.now(), type, data });
  }

  // ── overlay ───────────────────────────────────────────────────────────────

  get isVisible(): boolean {
    return this.visible;
  }

  show(): void {
    if (this.visible) return;
    this.visible = true;
    const { title, defaultTab } = this.opts;
    this.overlay ??= new DomOverlay({
      title,
      defaultTab: defaultTab === "sprites" ? "objects" : defaultTab,
      source: this,
      onClose: () => this.hide(),
      onExport: () => this.downloadSession(),
    });
    this.overlay.mount();
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.overlay?.unmount();
  }

  toggle(): void {
    if (this.visible) this.hide();
    else this.show();
  }

  // ── export ────────────────────────────────────────────────────────────────

  exportSession(): SessionExport {
    return {
      startedAt: this.startedAt,
      durationMs: Date.now() - this.startedAt,
      series: this.globals.exportSeries(),
      events: this.events.toArray(),
      messages: this.messages.toArray(),
      entities: this.entities.list().map((e) => ({
        id: e.id, meta: { ...e.meta }, events: e.events.toArray(), series: e.metrics.exportSeries(),
      })),
      drawn: this.objects.drawn.list().map(({ scene, last, metrics }) => ({
        scene, name: last.name, kind: last.kind, facts: Object.fromEntries(last.facts), series: metrics.exportSeries(),
      })),
      scenes: this.scenes.list().map(({ key, tracked }) => ({
        key, meta: { ...tracked.meta }, series: tracked.metrics.exportSeries(),
      })),
      culling: this.culling.list().map((c) => ({
        sceneKey: c.sceneKey,
        series: c.metrics.exportSeries(),
        byKind: Object.fromEntries(c.kinds().map(({ kind, metrics }) => [kind, metrics.exportSeries()])),
      })),
      server: this.server.last && { series: this.server.metrics.exportSeries(), last: this.server.last },
    };
  }

  downloadSession(filename = `pog-session-${Date.now()}.json`): void {
    const url = URL.createObjectURL(new Blob([stringifySession(this.exportSession())], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private urlFlagOn(): boolean {
    const { urlFlag } = this.opts;
    if (!urlFlag) return false;
    const given = new URLSearchParams(window.location.search).get(urlFlag);
    try {
      if (given === "0" || given === "1") sessionStorage.setItem(`pog:${urlFlag}`, given);
      return (given ?? sessionStorage.getItem(`pog:${urlFlag}`)) === "1";
    } catch {
      return given === "1"; // storage blocked: only the address counts
    }
  }
}

/**
 * Payloads, event data and entity meta are the caller's objects: they can hold
 * an engine object, a cycle or a BigInt, and one of those must not lose the
 * whole export.
 */
export function stringifySession(session: SessionExport): string {
  const safe = (v: unknown): unknown => {
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return `[binary ${v.byteLength} B]`;
    try {
      JSON.stringify(v);
      return v;
    } catch {
      return "[not serialisable]";
    }
  };
  const safeValues = (o: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, safe(v)]));
  const safeEvent = (e: NetEvent): NetEvent => (e.data ? { ...e, data: safeValues(e.data) } : e);
  return JSON.stringify({
    ...session,
    events: session.events.map(safeEvent),
    messages: session.messages.map((m) => ({ ...m, payload: safe(m.payload) })),
    entities: session.entities.map((e) => ({ ...e, meta: safeValues(e.meta), events: e.events.map(safeEvent) })),
  }, null, 2);
}
