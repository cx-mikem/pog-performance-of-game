import { run } from "./groundTruth";
import * as THREE from "three";
import { threeCase } from "./threeCase";

run(() => {
  const renderer = new THREE.WebGLRenderer();
  // A game that resets the counters itself, or here never does. The r150 case keeps three's default.
  renderer.info.autoReset = false;
  return threeCase(THREE, renderer, true);
});
