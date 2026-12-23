import type { PogPlugin } from "../../src/phaser";
import { busy, check, equal, truth, until, wait } from "./groundTruth";

const last = (row: any, name: string): number | undefined => row?.metrics.get(name)?.samples.last();

/** The same game for every Phaser version and renderer. */
export async function phaserCase(Phaser: any, registerPog: any, webgl: boolean): Promise<void> {
  class World extends Phaser.Scene {
    constructor() { super("World"); }
    create(this: any): void {
      for (let i = 0; i < 120; i++) this.add.rectangle(20 + (i % 20) * 30, 60 + Math.floor(i / 20) * 40, 20, 20, 0x7ee2ff);
      const box = this.add.container(320, 400, [this.add.rectangle(0, 0, 60, 30, 0xffb86b), this.add.rectangle(50, 0, 20, 30, 0xff7676)]);
      this.boss = box;
      for (let i = 0; i < 4; i++) this.add.text(40 + i * 140, 440, `label ${i}`);
    }
    update(this: any): void { this.boss.x = 320 + Math.sin(this.time.now / 300) * 100; }
  }
  class Hud extends Phaser.Scene {
    constructor() { super("HUD"); }
    create(this: any): void { this.add.text(10, 10, "HUD"); this.add.rectangle(600, 20, 40, 20, 0xffffff); }
  }
  class Late extends Phaser.Scene {
    constructor() { super("Late"); }
  }

  const game = new Phaser.Game(registerPog({
    type: webgl ? Phaser.WEBGL : Phaser.CANVAS, width: 640, height: 480, banner: false, scene: [World, Hud],
  }, { title: "MY PHASER GAME", startVisible: true }));
  let perFrame = 0, before = 0;
  await new Promise<void>((r) => game.events.once("ready", () => r()));
  game.events.on("prerender", () => { before = truth.calls; });
  game.events.on("postrender", () => { perFrame = truth.calls - before; });
  game.scene.start("HUD");
  const pog = game.plugins.get("POG") as PogPlugin;
  const row = (key: string): any => pog.scenes.get(key);
  await until(() => last(row("World"), "fps") && last(row("HUD"), "fps"));

  equal("options reach the plugin", document.querySelector(".pog-title")?.textContent, "MY PHASER GAME");
  equal("one row per scene", pog.scenes.list().map((s) => s.key), ["World", "HUD"]);
  equal("this.pog is mapped", game.scene.getScene("World").pog === pog, true);
  if (webgl) {
    equal("scenes' draw calls match what reached the GPU", (last(row("World"), "drawCalls") ?? 0) + (last(row("HUD"), "drawCalls") ?? 0), perFrame);
  }
  check("draw calls are counted", (last(row("World"), "drawCalls") ?? 0) + (last(row("HUD"), "drawCalls") ?? 0) > 0);
  equal("objects, containers included", last(row("World"), "objects"), 120 + 1 + 2 + 4);
  check("fps", (last(row("World"), "fps") ?? 0) > 0, last(row("World"), "fps"));
  check("update and render time", last(row("World"), "updateMs") !== undefined && (last(row("World"), "renderMs") ?? 0) > 0);
  check("renderer and version are named", row("World").meta.engine === `Phaser ${Phaser.VERSION}` && row("World").meta.renderer === (webgl ? "WebGL" : "Canvas"), row("World").meta);

  const boss = game.scene.getScene("World").boss;
  pog.sprites.attach(boss, { label: "boss" });
  await wait(300);
  check("a tracked object moves", (pog.objects.list()[0].metrics.get("speed")?.stats().max ?? 0) > 0);

  await until(() => pog.objects.drawn.list().length >= 4);
  equal("what the scenes draw, by type", pog.objects.drawn.list().map((d) => [d.scene, d.last.name, d.last.value]).sort(), [
    ["HUD", "Rectangle", 1], ["HUD", "Text", 1], ["World", "Rectangle", 122], ["World", "Text", 4],
  ]);

  busy(400);
  await wait(500);
  check("a one-frame hitch shows", row("World").metrics.get("frameMsWorst").stats().max >= 300, row("World").metrics.get("frameMsWorst").stats().max);

  game.scene.add("Late", Late, true);
  await wait(300);
  check("a scene added later is tracked", row("Late")?.active === true);

  const world = row("World");
  game.scene.stop("World");
  await wait(200);
  equal("a stopped scene keeps its row", [row("World") === world, world.active], [true, false]);
  equal("a destroyed object is dropped", pog.objects.size(), 0);
  const samples = world.metrics.get("frameMs").samples.size;
  game.scene.start("World");
  await wait(400);
  check("a restarted scene resumes its row", row("World") === world && world.active && world.metrics.get("frameMs").samples.size > samples);
  pog.culling.sample("World", { visible: 80, processed: 127, byKind: { box: { visible: 76, processed: 122 }, label: { visible: 4, processed: 5 } } });
  await wait(400);

  (window as any).finish = () => {
    const gl = game.renderer.gl;
    pog.destroy();
    game.plugins.removeGlobalPlugin("POG");
    equal("removal unmounts the overlay", document.querySelectorAll(".pog-root").length, 0);
    if (gl) equal("removal unwraps the context", Object.keys(gl).filter((k) => /^draw(Arrays|Elements)$/.test(k)), []);
    game.destroy(true);
  };
}
