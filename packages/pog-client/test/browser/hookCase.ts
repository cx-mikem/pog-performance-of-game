import { pog } from "../../src/hook";
import type { Pog } from "../../src/index";
import { check, equal, truth, until, wait } from "./groundTruth";

const last = (row: any, name: string): number | undefined => row?.metrics.get(name)?.samples.last();

const fakeRoom = (): any => {
  const room: any = { asked: 0, left: 0, send() {}, onMessage: () => () => { room.left++; } };
  room.onLeave = Object.assign(() => {}, { remove() {} });
  room.connection = { isOpen: true, send: () => { room.asked++; } };
  return room;
};

/** The hook on a Phaser game that is already running, with the room handed over first. */
export async function hookCase(Phaser: any): Promise<void> {
  const make = (key: string, n: number) => class extends Phaser.Scene {
    constructor() { super(key); }
    create(this: any): void { for (let i = 0; i < n; i++) this.add.rectangle(20 + i * 12, 60, 10, 10, 0x7ee2ff); }
  };
  const first = fakeRoom(), second = fakeRoom();
  pog.room(first);

  const game = new Phaser.Game({ type: Phaser.WEBGL, width: 640, height: 480, banner: false, scene: [make("World", 30)] });
  await new Promise<void>((r) => game.events.once("ready", () => r()));
  await wait(400);
  let ready: Pog | null = null;
  pog.ready((p) => { ready = p; });
  equal("nothing runs before the game is handed over", document.querySelectorAll(".pog-root").length + first.asked, 0);

  const undo = pog.game(game, { title: "HOOKED", startVisible: true });
  equal("handing it over twice is the same as once", pog.game(game), undo);
  check("ready() gets the Pog", ready !== null);
  const core = ready! as Pog;
  const row = (key: string): any => core.scenes.get(key);
  await until(() => last(row("World"), "fps"));
  equal("options arrive", document.querySelector(".pog-title")?.textContent, "HOOKED");
  equal("objects of the running scene", last(row("World"), "objects"), 30);
  check("engine is named", /^Phaser( \d.*)?$/.test(row("World").meta.engine), row("World").meta.engine);

  let perFrame = 0, before = 0;
  game.events.on("prerender", () => { before = truth.calls; });
  game.events.on("postrender", () => { perFrame = truth.calls - before; });
  await wait(400);
  equal("draw calls match what reached the GPU", last(row("World"), "drawCalls"), perFrame);
  game.scene.add("Late", make("Late", 5), true);
  await wait(400);
  check("a scene added later is tracked", row("Late")?.active === true);

  await until(() => first.asked > 0);
  check("a room given before the game is attached", first.asked > 0, first.asked);
  pog.room(second);
  await until(() => second.asked > 0);
  equal("a new room replaces the last", [first.left, second.left, second.asked > 0], [1, 0, true]);

  (window as any).finish = () => {
    undo();
    const gl = game.renderer.gl;
    equal("taking the game back stops its rows", [row("World").active, row("Late").active], [false, false]);
    equal("and unwraps the context", Object.keys(gl).filter((k) => /^draw(Arrays|Elements)$/.test(k)), []);
    core.destroy();
    game.destroy(true);
  };
}
