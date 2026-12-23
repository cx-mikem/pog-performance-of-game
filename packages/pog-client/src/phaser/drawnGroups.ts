import type Phaser from "phaser";
import type { DrawnSample } from "../inspectors/DrawnObjects";

type Shown = { type: string; visible: boolean; texture?: { key: string }; list?: unknown };

/** A scene's display list, containers opened, grouped by type and picture. */
export function phaserDrawnGroups(scene: Phaser.Scene): DrawnSample[] {
  const groups = new Map<string, { name: string; kind: string; shown: number; all: number }>();
  const add = (list: readonly Shown[], hidden: boolean): void => {
    for (const o of list) {
      const out = hidden || !o.visible;
      if (Array.isArray(o.list)) {
        add(o.list as Shown[], out);
        continue;
      }
      // Other types make a texture of their own, under a name that says nothing.
      const picture = o.type === "Sprite" || o.type === "Image" ? o.texture?.key : undefined;
      const name = picture ?? o.type, key = `${o.type}/${name}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { name, kind: o.type, shown: 0, all: 0 }));
      g.all++;
      if (!out) g.shown++;
    }
  };
  add(scene.children.list as unknown as Shown[], false);
  return Array.from(groups.values(), (g) => ({
    name: g.name, kind: g.kind, value: g.shown, series: "visible", unit: `visible of ${g.all}`,
    facts: [["in the scene", String(g.all)]],
  }));
}
