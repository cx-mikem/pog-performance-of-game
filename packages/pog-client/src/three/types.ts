// The parts of Three.js that POG touches, written out instead of imported:
// they are the same in WebGLRenderer and WebGPURenderer and across releases,
// so POG needs neither `three` at run time nor `@types/three` to type-check.

export interface ThreeObjectLike {
  readonly isScene?: boolean;
  readonly isMesh?: boolean;
  readonly isInstancedMesh?: boolean;
  readonly isBatchedMesh?: boolean;
  readonly isSkinnedMesh?: boolean;
  readonly isLine?: boolean;
  readonly isPoints?: boolean;
  readonly isSprite?: boolean;
  name: string;
  visible: boolean;
  parent: ThreeObjectLike | null;
  children: ThreeObjectLike[];
  layers: { mask: number };
  /** InstancedMesh only. */
  count?: number;
  material?: ThreeMaterialLike | ThreeMaterialLike[];
  geometry?: {
    name?: string;
    type?: string;
    groups: Array<{ materialIndex?: number; start: number; count: number }>;
    index?: { count: number } | null;
    attributes?: { position?: { count: number } };
    drawRange?: { start: number; count: number };
    /** InstancedBufferGeometry: copies drawn by a plain Mesh. Infinity until set; three then uses the buffers' length. */
    isInstancedBufferGeometry?: boolean;
    instanceCount?: number;
    _maxInstanceCount?: number;
  };
  /** BatchedMesh only: what it sends in its one draw call. Private in Three.js, so it may be missing. */
  _multiDrawCounts?: ArrayLike<number>;
  _multiDrawCount?: number;
}

export interface ThreeMaterialLike {
  name?: string;
  visible: boolean;
}

export interface ThreeCameraLike {
  layers: { mask: number };
}

export interface ThreeRenderItemLike {
  object: ThreeObjectLike | null;
  /** The part of the geometry this material draws, when the mesh has several. */
  group?: { start: number; count: number } | null;
}

export interface ThreeRenderListLike {
  opaque: ThreeRenderItemLike[];
  transmissive: ThreeRenderItemLike[];
  transparent: ThreeRenderItemLike[];
}

export interface ThreeInfoLike {
  render: { triangles: number; points: number; lines: number };
  /** WebGPURenderer adds byte sizes (`total`) and its own program count. */
  memory: { geometries: number; textures: number; programs?: number; total?: number };
  programs?: unknown[] | null;
  update: (...args: any[]) => void;
}

export interface ThreeRendererLike {
  readonly isWebGLRenderer?: boolean;
  readonly isWebGPURenderer?: boolean;
  readonly domElement: { width: number; height: number };
  readonly info: any;
  render: (scene: any, camera: any) => any;
  /** WebGLRenderer only. */
  shadowMap?: any;
  /** WebGLRenderer only. */
  renderLists?: any;
  /** WebGPURenderer only. */
  backend?: any;
  getContext?: () => any;
}
