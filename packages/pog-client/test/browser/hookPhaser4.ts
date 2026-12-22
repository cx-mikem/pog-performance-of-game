import { run } from "./groundTruth";
import Phaser from "phaser";
import { hookCase } from "./hookCase";

run(() => hookCase(Phaser));
