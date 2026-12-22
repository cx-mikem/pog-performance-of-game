import { run } from "./groundTruth";
// @ts-expect-error an old release, without types
import * as THREE from "three-150";
import { threeCase } from "./threeCase";

run(() => threeCase(THREE, new THREE.WebGLRenderer(), true));
