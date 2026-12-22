import { run } from "./groundTruth";
import Phaser from "phaser";
import { registerPog } from "../../src/phaser";
import { phaserCase } from "./phaserCase";

run(() => phaserCase(Phaser, registerPog, !location.search.includes("canvas")));
