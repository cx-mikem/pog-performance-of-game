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
  geometry?: { groups: Array<{ materialIndex?: number }> };
}

export interface ThreeMaterialLike {
  visible: boolean;
}

export interface ThreeCameraLike {
  layers: { mask: number };
}

export interface ThreeRenderListLike {
  opaque: Array<{ object: ThreeObjectLike | null }>;
  transmissive: Array<{ object: ThreeObjectLike | null }>;
  transparent: Array<{ object: ThreeObjectLike | null }>;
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
