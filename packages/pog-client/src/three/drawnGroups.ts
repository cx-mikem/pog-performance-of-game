import type { DrawnSample } from "../inspectors/DrawnObjects";
import { kindOf } from "./sceneCensus";
import type { ThreeObjectLike, ThreeRenderItemLike, ThreeRenderListLike } from "./types";

interface Group { name: string; kind: string; triangles: number; draws: number; copies: number; meshes: Set<ThreeObjectLike> }

/** The mesh's own name, or that of what it is part of, or else what it is made of. */
function nameOf(o: ThreeObjectLike, root: ThreeObjectLike): string {
  for (let at: ThreeObjectLike | null = o; at && at !== root; at = at.parent) if (at.name) return at.name;
  const material = Array.isArray(o.material) ? o.material[0] : o.material;
  return o.geometry?.name || material?.name || `unnamed ${o.geometry?.type ?? kindOf(o)}`;
}

/** How many copies one draw makes, or null for a mesh that is not instanced. */
function instancesOf(o: ThreeObjectLike): number | null {
  if (o.isInstancedMesh) return o.count ?? 0;
  const g = o.geometry;
  if (!g?.isInstancedBufferGeometry) return null;
  const n = Math.min(g.instanceCount ?? Infinity, g._maxInstanceCount ?? Infinity);
  return Number.isFinite(n) ? n : 1;
}

/** Triangles of one copy, by three's own rules: the index or the vertices, cut by the draw range and the material group. */
function trianglesOf(o: ThreeObjectLike, group: ThreeRenderItemLike["group"]): number {
  if (o.isSprite) return 2;
  if (!o.isMesh) return 0;
  if (o.isBatchedMesh && o._multiDrawCounts) {
    let n = 0;
    for (let i = 0; i < (o._multiDrawCount ?? 0); i++) n += o._multiDrawCounts[i];
    return n / 3;
  }
  const g = o.geometry;
  const total = g?.index?.count ?? g?.attributes?.position?.count ?? 0;
  const range = g?.drawRange ?? { start: 0, count: Infinity };
  const start = Math.max(range.start, group?.start ?? 0);
  const end = Math.min(total, range.start + range.count, group ? group.start + group.count : Infinity);
  return Math.max(0, end - start) / 3;
}

/** Everything the scene could draw. For WebGPURenderer, which does not show what passed its frustum test. */
function* everything(root: ThreeObjectLike): Generator<ThreeRenderItemLike> {
  const stack = [root];
  while (stack.length > 0) {
    const o = stack.pop()!;
    if (!o.visible) continue;
    if (kindOf(o)) {
      if (Array.isArray(o.material)) for (const group of o.geometry?.groups ?? []) yield { object: o, group };
      else yield { object: o };
    }
    stack.push(...o.children);
  }
}

function* inView(root: ThreeObjectLike, list: ThreeRenderListLike): Generator<ThreeRenderItemLike> {
  for (const items of [list.opaque, list.transmissive, list.transparent]) {
    for (const item of items) if (item.object && (item.object.parent || item.object === root)) yield item;
  }
}

/** What a scene draws, grouped by name, so a hundred trees are one row. Without `list`, what is out of view counts too. */
export function drawnGroups(root: ThreeObjectLike, list?: ThreeRenderListLike): DrawnSample[] {
  const groups = new Map<string, Group>();
  for (const { object, group: part } of list ? inView(root, list) : everything(root)) {
    const o = object!, instances = instancesOf(o);
    const kind = instances !== null && o.isMesh ? "instanced" : kindOf(o);
    const copies = instances ?? (o.isBatchedMesh ? o._multiDrawCount ?? 1 : 1);
    if (!kind || copies === 0) continue;
    const name = nameOf(o, root), key = `${kind}/${name}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { name, kind, triangles: 0, draws: 0, copies: 0, meshes: new Set() }));
    g.draws++;
    if (!g.meshes.has(o)) g.copies += copies;
    g.meshes.add(o);
    g.triangles += trianglesOf(o, part) * (instances ?? 1);
  }
  return Array.from(groups.values(), (g) => ({
    name: g.name, kind: g.kind, value: Math.round(g.triangles), series: "triangles", unit: `tri · ${g.copies}×`,
    facts: [["copies", String(g.copies)], ["meshes", String(g.meshes.size)], ["draw calls", String(g.draws)]],
  }));
}
