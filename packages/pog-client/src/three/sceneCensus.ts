import type { CullingSample, KindCounts } from "../inspectors/CullingInspector";
import type { ThreeCameraLike, ThreeObjectLike, ThreeRenderListLike } from "./types";

export function kindOf(o: ThreeObjectLike): string | null {
  if (o.isMesh) {
    return o.isInstancedMesh ? "instanced" : o.isBatchedMesh ? "batched" : o.isSkinnedMesh ? "skinned" : "mesh";
  }
  if (o.isSprite) return "sprite";
  if (o.isLine) return "line";
  if (o.isPoints) return "points";
  return null;
}

/** Render items an object makes when it is in view: one, or one per material group. */
function itemsOf(o: ThreeObjectLike): number {
  const { material } = o;
  if (!Array.isArray(material)) return material?.visible ? 1 : 0;
  let n = 0;
  for (const group of o.geometry?.groups ?? []) if (material[group.materialIndex ?? 0]?.visible) n++;
  return n;
}

/**
 * Counts what is in a scene against what the renderer's frustum test let
 * through. Both sides count render items by three's own rules (hidden subtrees
 * skipped, layers tested, one item per visible material group), so the
 * difference is exactly what frustum culling saved.
 */
export class SceneCensus {
  /** Every node in the scene graph, hidden ones and lights included. */
  objects = 0;
  /** Copies drawn by the InstancedMeshes in view. */
  instances = 0;
  readonly culling = { visible: 0, processed: 0, byKind: {} as Record<string, KindCounts> } satisfies CullingSample;
  private readonly stack: ThreeObjectLike[] = [];
  private readonly hidden: boolean[] = [];

  take(root: ThreeObjectLike, camera: ThreeCameraLike, list: ThreeRenderListLike): void {
    this.objects = this.instances = this.culling.visible = this.culling.processed = 0;
    for (const kind in this.culling.byKind) {
      this.culling.byKind[kind].visible = this.culling.byKind[kind].processed = 0;
    }
    this.countScene(root, camera);
    this.countDrawn(root, list.opaque);
    this.countDrawn(root, list.transmissive);
    this.countDrawn(root, list.transparent);
  }

  private countScene(root: ThreeObjectLike, camera: ThreeCameraLike): void {
    const { stack, hidden } = this;
    stack.push(root);
    hidden.push(false);
    while (stack.length > 0) {
      const o = stack.pop()!;
      const isHidden = hidden.pop()! || !o.visible;
      this.objects++;
      if (!isHidden && (o.layers.mask & camera.layers.mask) !== 0) {
        const kind = kindOf(o);
        const items = kind ? itemsOf(o) : 0;
        if (items > 0) {
          this.counts(kind!).processed += items;
          this.culling.processed += items;
        }
      }
      for (let i = 0; i < o.children.length; i++) {
        stack.push(o.children[i]);
        hidden.push(isHidden);
      }
    }
  }

  private countDrawn(root: ThreeObjectLike, items: ThreeRenderListLike["opaque"]): void {
    for (let i = 0; i < items.length; i++) {
      const o = items[i].object;
      // The renderer adds its own background mesh to the list: it is in no scene.
      if (!o || (o.parent === null && o !== root)) continue;
      const kind = kindOf(o);
      if (!kind) continue;
      this.counts(kind).visible++;
      this.culling.visible++;
      if (o.isInstancedMesh) this.instances += o.count ?? 0;
    }
  }

  private counts(kind: string): KindCounts {
    return (this.culling.byKind[kind] ??= { visible: 0, processed: 0 });
  }
}
