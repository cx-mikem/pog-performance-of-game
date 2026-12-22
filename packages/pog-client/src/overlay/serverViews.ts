import type {
  MessageSummary, RoomSummary, SectionSummary, ServerSnapshot,
} from "../../../pog-server/src/protocol";
import type { SceneInspector } from "../inspectors/SceneInspector";
import type { HealthLevel, ServerInspector } from "../inspectors/ServerInspector";
import { el, formatNumber, KeyedViews, setText } from "./dom";
import { Sparkline } from "./Sparkline";

const CHART_WIDTH = 158;

export const formatBytes = (v: number): string =>
  (v >= 1048576 ? `${(v / 1048576).toFixed(1)} MB` : v >= 1024 ? `${(v / 1024).toFixed(1)} KB` : `${v.toFixed(0)} B`);
const oneDecimal = (v: number): string => (v < 100 ? v.toFixed(1) : v.toFixed(0));
/** A budget: 50, but 16.7. */
const limit = (v: number): string => (Number.isInteger(v) ? String(v) : oneDecimal(v));
const perSecond = (v: number): string => `${v < 10 && !Number.isInteger(v) ? v.toFixed(1) : formatNumber(Math.round(v))}/s`;

const setLevel = (e: HTMLElement, level: HealthLevel | "none"): void => {
  if (e.dataset.level !== level) e.dataset.level = level;
};

/** One line on every tab: this client next to its server, to see at once which of them is slow. */
export class HealthStrip {
  readonly root = el("div", "pog-strip");
  private readonly client = this.half("client");
  private readonly server = this.half("server");

  private half(name: string): { root: HTMLElement; dot: HTMLElement; text: HTMLElement } {
    const dot = el("span", "pog-dot"), text = el("b");
    const root = el("div", `pog-half ${name}`, [dot, `${name} `, text]);
    this.root.append(root);
    return { root, dot, text };
  }

  constructor(onServer: () => void) {
    this.server.root.addEventListener("click", onServer);
    this.server.root.title = "Open the server tab";
  }

  update(scenes: SceneInspector, server: ServerInspector): void {
    const status = server.status();
    this.root.style.display = status === "live" || status === "lost" ? "" : "none";

    const frame = scenes.list().find(({ tracked }) => tracked.active && tracked.metrics.get("fps"))?.tracked.metrics;
    const fps = frame?.get("fps")?.samples.last() ?? 0;
    setText(this.client.text, frame ? `${fps.toFixed(0)} fps · ${oneDecimal(frame.get("frameMs")?.samples.last() ?? 0)} ms` : "—");
    setLevel(this.client.dot, !frame ? "none" : fps >= 50 ? "ok" : fps >= 28 ? "warn" : "bad");

    const tick = server.last?.room.tick;
    setText(this.server.text, status === "lost" ? "no answer"
      : tick ? `${oneDecimal(tick.meanMs)} of ${limit(tick.budgetMs)} ms`
        : `${oneDecimal(server.last?.process.loopPct ?? 0)}% busy`);
    setLevel(this.server.dot, status === "lost" ? "bad" : server.health()?.level ?? "none");
  }
}

interface BarModel {
  key: string;
  name: string;
  value: string;
  unit: string;
  /** 0 to 1. */
  share: number;
  here?: boolean;
}

class BarRow {
  readonly root = el("div", "pog-bar-row");
  private readonly fill = el("div", "fill");
  private readonly name = el("div", "name");
  private readonly value = el("div", "val");
  private readonly unit = el("div", "unit");

  constructor() {
    this.root.append(this.fill, this.name, this.value, this.unit);
  }

  update(m: BarModel): void {
    this.fill.style.width = `${Math.min(100, m.share * 100).toFixed(1)}%`;
    this.root.classList.toggle("here", m.here === true);
    setText(this.name, m.name);
    this.name.title = m.name;
    setText(this.value, m.value);
    setText(this.unit, m.unit);
  }
}

class BarList {
  readonly root = el("div", "pog-bars");
  private readonly host = el("div");
  private readonly rows = new KeyedViews<BarModel, BarRow>(this.host, () => new BarRow());

  constructor(title: string, note: string) {
    this.root.append(el("h4", "", [title, el("span", "", [note])]), this.host);
  }

  update(models: BarModel[]): void {
    this.root.style.display = models.length > 0 ? "" : "none";
    this.rows.update(models);
  }
}

class Cell {
  readonly root = el("div");
  private readonly num = el("div", "num");
  private readonly sub = el("div", "sub");

  constructor(label: string) {
    this.root.append(el("div", "label", [label]), this.num, this.sub);
  }

  update(num: string, sub: string): void {
    setText(this.num, num);
    setText(this.sub, sub);
  }
}

/** The server tab. */
export class ServerPanel {
  readonly root = el("div", "pog-server");
  private readonly verdict = el("div", "pog-verdict");
  private readonly title = el("b");
  private readonly reason = el("span");
  private readonly tick = new Cell("tick");
  private readonly loop = new Cell("process busy");
  private readonly players = new Cell("clients");
  private readonly out = new Cell("sent");
  private readonly memory = new Cell("heap");
  private readonly stall = new Cell("longest stall");
  private readonly tickChart = new Sparkline({ width: CHART_WIDTH, height: 34, min: 0 });
  private readonly loopChart = new Sparkline({ width: CHART_WIDTH, height: 34, min: 0 });
  private readonly tickLabel = el("div", "sub");
  private readonly sections = new BarList("Where this room's time goes", "ms per second");
  private readonly sent = new BarList("Sent to clients", "all clients together");
  private readonly received = new BarList("Received from clients", "all clients together");
  private readonly rooms = new BarList("Rooms in this process", "share of its time");

  constructor() {
    this.verdict.append(this.title, this.reason);
    const chart = (label: HTMLElement, spark: Sparkline): HTMLElement => el("div", "", [label, spark.canvas]);
    this.root.append(
      this.verdict,
      el("div", "pog-cull-counts", [this.tick, this.loop, this.stall, this.players, this.out, this.memory].map((c) => c.root)),
      el("div", "pog-charts", [
        chart(this.tickLabel, this.tickChart), chart(el("div", "sub", ["process busy, 0 to 100%"]), this.loopChart),
      ]),
      this.sections.root, this.sent.root, this.received.root, this.rooms.root,
    );
  }

  update(server: ServerInspector): void {
    const s = server.last;
    if (!s) return;
    const lost = server.status() === "lost";
    const health = server.health()!;
    this.root.classList.toggle("lost", lost);
    setLevel(this.verdict, lost ? "bad" : health.level);
    setText(this.title, lost ? "No answer" : health.title);
    setText(this.reason, lost ? "The server stopped sending. These are its last numbers." : health.reason);

    const { room, process: p } = s;
    const { tick } = room;
    this.tick.update(tick ? `${oneDecimal(tick.meanMs)} ms` : "no loop",
      tick ? `worst ${oneDecimal(tick.worstMs)} of ${limit(tick.budgetMs)}` : "this room has none");
    this.loop.update(`${p.loopPct.toFixed(0)}%`, `this room ${room.busyPct.toFixed(0)}%`);
    this.stall.update(`${p.stallMs.toFixed(0)} ms`, `gc ${oneDecimal(p.gcMs)} ms/s`);
    this.players.update(String(room.clients), `${p.clients} in ${p.rooms} room${p.rooms === 1 ? "" : "s"}`);
    this.out.update(`${formatBytes(room.bytesOut)}/s`, room.clients > 0 ? `${formatBytes(room.bytesOut / room.clients)}/s each` : "");
    this.memory.update(`${p.heapMb.toFixed(0)} MB`, `rss ${p.rssMb.toFixed(0)} MB`);

    const worst = server.metrics.get("tickMsWorst"), loop = server.metrics.get("loopPct");
    if (tick && worst) {
      const top = Math.max(tick.budgetMs, worst.stats().max);
      setText(this.tickLabel, `worst tick, 0 to ${limit(top)} ms`);
      this.tickChart.draw(worst.samples, top);
    }
    if (loop) this.loopChart.draw(loop.samples, 100);

    this.sections.update(sectionRows(room.sections));
    this.sent.update(messageRows(room.messagesOut));
    this.received.update(messageRows(room.messagesIn));
    this.rooms.update(s.rooms.length > 1 ? roomRows(s) : []);
  }
}

function sectionRows(sections: SectionSummary[]): BarModel[] {
  const total = sections.reduce((sum, s) => sum + s.ms, 0) || 1;
  return sections.map((s) => ({
    key: s.name, name: s.name, value: oneDecimal(s.ms), unit: `${perSecond(s.calls)} · worst ${oneDecimal(s.worstMs)}`, share: s.ms / total,
  }));
}

function messageRows(messages: MessageSummary[]): BarModel[] {
  const total = messages.reduce((sum, m) => sum + m.bytes, 0) || 1;
  return messages.map((m) => ({
    key: m.type, name: m.type, value: `${formatBytes(m.bytes)}/s`, unit: perSecond(m.count), share: m.bytes / total,
  }));
}

function roomRows(s: ServerSnapshot): BarModel[] {
  return s.rooms.map((r: RoomSummary) => ({
    key: r.id, name: `${r.name} ${r.id}`, here: r.id === s.room.id, share: r.busyPct / 100,
    value: `${oneDecimal(r.busyPct)}%`,
    unit: `${r.clients} client${r.clients === 1 ? "" : "s"}${r.tick ? ` · ${oneDecimal(r.tick.meanMs)} of ${limit(r.tick.budgetMs)} ms` : ""}`,
  }));
}
