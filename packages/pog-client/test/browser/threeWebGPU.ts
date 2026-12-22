import { run } from "./groundTruth";
import * as THREE from "three/webgpu";
import { threeCase } from "./threeCase";

run(async () => {
  const renderer = new THREE.WebGPURenderer({ forceWebGL: true });
  await renderer.init();
  await threeCase(THREE, renderer, false);
});
