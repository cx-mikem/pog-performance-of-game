import type { Series } from "../core/MetricsRegistry";
import type { SampleRing } from "../core/RingBuffer";
import type { TrackedCulling } from "../inspectors/CullingInspector";
import { el, formatNumber, KeyedViews, setText } from "./dom";
import { domOverlayColor as oc } from "./overlayTokens";
import { Sparkline } from "./Sparkline";

const WIDE = 336;
/** Below this many objects a low cull rate saves nothing worth a warning (a HUD scene). */
const CULL_WARN_MIN = 50;

export interface RowModel {
  key: string;
  name: string;
  pill?: string;
  value: string;
  unit: string;
  samples?: SampleRing;
  selected: boolean;
  inactive?: boolean;
}

export class RowView {
  readonly root = el("div", "pog-row");
  private readonly pill = el("span", "pog-pill");
  private readonly label = el("span");
  private readonly value = el("div", "val");
  private readonly unit = el("div", "unit");
  private spark: Sparkline | null = null;

  constructor(model: RowModel) {
    this.root.dataset.key = model.key;
    this.root.append(el("div", "name", [this.pill, this.label]), this.value, this.unit);
  }

  update(m: RowModel): void {
    this.root.classList.toggle("selected", m.selected);
    this.root.classList.toggle("inactive", m.inactive === true);
    this.pill.style.display = m.pill ? "" : "none";
    setText(this.pill, m.pill ?? "");
    setText(this.label, m.name);
    if (this.label.title !== m.name) this.label.title = m.name; // the row may have cut it off
    setText(this.value, m.value);
    setText(this.unit, m.unit);
    if (!m.samples) return;
    if (!this.spark) {
      this.spark = new Sparkline({ width: 80, height: 18 });
      this.root.append(this.spark.canvas);
    }
    this.spark.draw(m.samples);
  }
}

/** One series in the detail pane: its statistics and a wide chart. */
export class SeriesView {
  readonly root = el("div");
  private readonly stats = el("div", "pog-stats");
  private readonly numbers = new Map<string, HTMLElement>();
  private readonly spark = new Sparkline({ width: WIDE, height: 36 });

  constructor({ series }: { series: Series }) {
    for (const name of ["last", "mean", "p95", "min", "max"]) {
      const value = el("b");
      this.numbers.set(name, value);
      this.stats.append(`${name} `, value);
    }
    this.root.append(el("h4", "", [series.unit ? `${series.name} (${series.unit})` : series.name]), this.stats, this.spark.canvas);
  }

  update({ series }: { series: Series }): void {
    const s = series.stats();
    for (const name of ["last", "mean", "p95", "min", "max"] as const) {
      setText(this.numbers.get(name)!, formatNumber(s[name]));
    }
    this.spark.draw(series.samples);
  }
}

export interface KindModel {
  key: string;
  visible: number;
  processed: number;
}

class CullBar {
  readonly root = el("div", "pog-cull-bar");
  private readonly visible = el("div", "seg-vis");

  constructor() {
    const culled = el("div", "seg-cull");
    culled.style.width = "100%";
    this.root.append(culled, this.visible);
  }

  update(visible: number, processed: number): void {
    this.visible.style.width = `${processed > 0 ? ((visible / processed) * 100).toFixed(1) : 0}%`;
  }
}

const culledPct = (visible: number, processed: number): number =>
  (processed > 0 ? (1 - visible / processed) * 100 : 0);

class KindView {
  readonly root = el("div", "pog-row");
  private readonly value = el("div", "val");
  private readonly unit = el("div", "unit");
  private readonly bar = new CullBar();

  constructor(m: KindModel) {
    this.root.style.cursor = "default";
    this.root.append(el("div", "name", [m.key]), this.value, this.unit, this.bar.root);
  }

  update(m: KindModel): void {
    setText(this.value, `${m.visible}/${m.processed}`);
    setText(this.unit, `${culledPct(m.visible, m.processed).toFixed(0)}%`);
    this.bar.update(m.visible, m.processed);
  }
}

export class CullCard {
  readonly root = el("div", "pog-cull-card");
  private readonly rate = el("div", "pog-cull-rate");
  private readonly bar = new CullBar();
  private readonly nums = [el("div", "num"), el("div", "num"), el("div", "num")];
  private readonly processedLine = new Sparkline({
    width: WIDE - 18, height: 38, min: 0, stroke: oc.processedLine, fill: oc.processedFill,
  });
  private readonly visibleLine = new Sparkline({
    width: WIDE - 18, height: 38, min: 0, stroke: oc.accent, fill: oc.visibleFill,
  });
  private readonly kinds: KeyedViews<KindModel, KindView>;

  constructor({ culling }: { culling: TrackedCulling }) {
    const spacer = el("div");
    spacer.style.flex = "1";
    const swatch = (color: string): HTMLElement => {
      const s = el("span", "sw");
      s.style.background = color;
      return s;
    };
    const kindHost = el("div");
    this.kinds = new KeyedViews(kindHost, (m) => new KindView(m));
    this.root.append(
      el("div", "pog-cull-head", [el("div", "key", [culling.sceneKey]), spacer, this.rate]),
      this.bar.root,
      el("div", "pog-cull-legend", [
        el("span", "", [swatch(oc.accent), "visible"]),
        el("span", "", [swatch(oc.culledSegment), "processed but culled"]),
      ]),
      el("div", "pog-cull-counts", ["visible", "processed", "culled"].map((label, i) =>
        el("div", "", [el("div", "label", [label]), this.nums[i]]))),
      el("div", "pog-cull-charts", [this.processedLine.canvas, this.visibleLine.canvas]),
      kindHost,
    );
  }

  update({ culling }: { culling: TrackedCulling }): void {
    const { visible, processed, byKind = {} } = culling.last() ?? { visible: 0, processed: 0 };
    const pct = culledPct(visible, processed);
    this.rate.className = `pog-cull-rate ${processed < CULL_WARN_MIN || pct >= 50 ? "" : pct >= 20 ? "warn" : "bad"}`;
    setText(this.rate, `${pct.toFixed(0)}% culled`);
    this.bar.update(visible, processed);
    [visible, processed, processed - visible].forEach((n, i) => setText(this.nums[i], String(n)));
    const seen = culling.metrics.get("visible"), all = culling.metrics.get("processed");
    if (seen && all) {
      // One scale for both lines, or the smaller would look as tall as the larger.
      const max = Math.max(1, all.stats().max);
      this.processedLine.draw(all.samples, max);
      this.visibleLine.draw(seen.samples, max);
    }
    this.kinds.update(Object.entries(byKind).map(([key, counts]) => ({ key, ...counts })));
  }
}
