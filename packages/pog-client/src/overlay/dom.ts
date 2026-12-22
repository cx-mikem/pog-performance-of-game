/** Build an element. Text goes in as text: names and ids can come from other players. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  children: Array<Node | string> = [],
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}

/** Set text only when it changed, so an idle overlay does not make the browser lay out again. */
export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

export function formatNumber(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e4) return `${(v / 1e3).toFixed(1)}k`;
  if (Number.isInteger(v)) return String(v);
  return abs < 10 ? v.toFixed(2) : v.toFixed(abs < 100 ? 1 : 0);
}

/**
 * Keeps one view per key between draws: makes the new ones, removes the gone
 * ones, updates the rest in place. Elements must outlive a redraw, or a click
 * that starts on one draw and ends on the next hits nothing.
 */
export class KeyedViews<M extends { key: string }, V extends { root: HTMLElement; update(model: M): void }> {
  private readonly views = new Map<string, V>();

  constructor(private readonly host: HTMLElement, private readonly create: (model: M) => V) {}

  update(models: readonly M[]): void {
    const keep = new Set<string>();
    models.forEach((model, i) => {
      keep.add(model.key);
      let view = this.views.get(model.key);
      if (!view) {
        view = this.create(model);
        this.views.set(model.key, view);
      }
      if (this.host.children[i] !== view.root) this.host.insertBefore(view.root, this.host.children[i] ?? null);
      view.update(model);
    });
    this.views.forEach((view, key) => {
      if (keep.has(key)) return;
      view.root.remove();
      this.views.delete(key);
    });
  }
}
