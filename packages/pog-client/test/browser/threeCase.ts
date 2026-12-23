import { registerThreePog } from "../../src/three";
import { busy, check, equal, truth, until, wait } from "./groundTruth";

const last = (row: any, name: string): number | undefined => row?.metrics.get(name)?.samples.last();

/** The same scene for every Three.js version: `THREE` is the build under test. */
export async function threeCase(THREE: any, renderer: any, webgl: boolean): Promise<void> {
  document.body.appendChild(renderer.domElement);
  renderer.setSize(640, 480);
  const originalRender = renderer.render;

  const world = new THREE.Scene();
  world.name = "World";
  world.background = new THREE.Color(0x101820);
  const camera = new THREE.PerspectiveCamera(60, 640 / 480, 0.1, 100);
  camera.position.set(0, 6, 14);
  camera.lookAt(0, 0, 0);
  const box = new THREE.BoxGeometry();
  const mat = new THREE.MeshStandardMaterial({ color: 0x7ee2ff });
  const add = (n: number, z: number): void => {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(box, mat);
      m.position.set((i % 10) - 4.5, 0, z - Math.floor(i / 10));
      m.castShadow = m.receiveShadow = true;
      world.add(m);
    }
  };
  add(40, 0); // in view
  add(60, 500); // far behind the camera
  const hiddenGroup = new THREE.Group();
  hiddenGroup.visible = false;
  hiddenGroup.add(new THREE.Mesh(box, mat));
  world.add(hiddenGroup);
  const crowd = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xffb86b }), 300);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 300; i++) crowd.setMatrixAt(i, m4.makeScale(0.2, 0.2, 0.2).setPosition((i % 30) / 3 - 5, 1.5, -Math.floor(i / 30) / 2));
  crowd.frustumCulled = false;
  crowd.name = "crowd";
  world.add(crowd);
  // Copies without InstancedMesh: a plain mesh whose geometry is instanced, with room for more than it draws.
  const grassGeometry = new THREE.InstancedBufferGeometry();
  grassGeometry.setIndex(box.getIndex());
  for (const name of ["position", "normal"]) grassGeometry.setAttribute(name, box.getAttribute(name));
  grassGeometry.setAttribute("aOffset", new THREE.InstancedBufferAttribute(new Float32Array(50 * 3), 3));
  grassGeometry.instanceCount = 25;
  const grass = new THREE.Mesh(grassGeometry, mat);
  grass.name = "grass";
  grass.frustumCulled = false;
  world.add(grass);
  world.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(5, 10, 5);
  sun.castShadow = true;
  world.add(sun);
  if (renderer.shadowMap) renderer.shadowMap.enabled = true;

  const hud = new THREE.Scene();
  hud.name = "HUD";
  const hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshBasicMaterial({ color: 0xff7676 }));
  badge.position.set(-0.75, 0.85, -0.5);
  hud.add(badge);
  // Not a Scene: how post-processing passes are drawn.
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0x7ee2ff }));
  quad.position.z = -0.5;

  const pog = registerThreePog(renderer, { title: "MY THREE GAME", startVisible: true });
  const boss = world.children[0];
  pog.objects.attach(boss, { label: "boss" });

  let perFrame = 0;
  let level = world;
  renderer.autoClear = false;
  const frame = (): void => {
    boss.rotation.y += 0.02;
    const before = truth.calls;
    // WebGPURenderer's clear() costs a draw of its own that belongs to no scene; without it the scenes add up.
    if (webgl) renderer.clear();
    renderer.render(level, camera);
    renderer.render(hud, hudCamera);
    renderer.render(quad, hudCamera);
    perFrame = truth.calls - before;
  };
  renderer.setAnimationLoop(frame);
  await until(() => last(pog.scenes.get("renderer"), "fps"));
  await wait(300);

  const rows = pog.scenes.list();
  equal("one row for the renderer, each scene, and the passes", rows.map((r) => r.key), ["renderer", "World", "HUD", "passes"]);
  const [total, w, h, p] = rows.map((r) => r.tracked);
  equal("draw calls match what reached the GPU", last(total, "drawCalls"), perFrame);
  if (webgl) {
    equal("shadow pass is told apart", last(w, "shadowDrawCalls"), 40);
    const c = pog.culling.get("World")!.last();
    equal("culling by kind", [c?.byKind?.mesh, c?.byKind?.instanced], [{ visible: 41, processed: 101 }, { visible: 1, processed: 1 }]);
    equal("instances", last(w, "instances"), 300);
    equal("scene objects", last(w, "objects"), 1 + 100 + 2 + 1 + 1 + 2);
  }
  equal("scenes add up to the total", (last(w, "drawCalls") ?? 0) + (last(h, "drawCalls") ?? 0) + (last(p, "drawCalls") ?? 0), last(total, "drawCalls"));
  check("triangles", (last(w, "triangles") ?? 0) >= 40 * 12 + 300 * 12, last(w, "triangles"));
  check("fps", (last(total, "fps") ?? 0) > 0, last(total, "fps"));
  check("render time", (last(total, "renderMs") ?? 0) > 0, last(total, "renderMs"));
  check("geometries", (last(total, "geometries") ?? 0) >= 3, last(total, "geometries"));
  check("renderer is named", /WebG/.test(total.meta.renderer ?? ""), total.meta);
  check("a tracked object has a position", pog.objects.list()[0].position() !== null);

  await until(() => pog.objects.drawn.list().length >= 4);
  const drawn = pog.objects.drawn.list().filter((d) => d.scene === "World").map((d) => [d.last.name, d.last.kind, d.last.value, d.last.facts.map((f) => f[1])]);
  // WebGPURenderer keeps to itself what is out of view, so there the 60 behind the camera count too.
  const boxes = webgl ? 40 : 100;
  equal("what the scene draws, most expensive first", drawn, [
    ["crowd", "instanced", 300 * 12, ["300", "1", "1"]],
    ["unnamed BoxGeometry", "mesh", boxes * 12, [String(boxes), String(boxes), String(boxes)]],
    ["grass", "instanced", 25 * 12, ["25", "1", "1"]],
  ]);
  if (webgl) {
    const world_ = pog.objects.drawn.list().filter((d) => d.scene === "World").reduce((n, d) => n + d.last.value, 0);
    equal("those triangles are the renderer's own count, less the shadows", world_ + 40 * 12, last(w, "triangles"));
  }

  busy(400);
  await wait(500);
  check("a one-frame hitch shows", total.metrics.get("frameMsWorst")!.stats().max >= 300, total.metrics.get("frameMsWorst")!.stats().max);

  const next = new THREE.Scene();
  next.name = "World";
  next.add(new THREE.Mesh(box, mat));
  level = hud;
  await wait(1300);
  level = next;
  await wait(400);
  equal("a new level of the same name reuses the row", pog.scenes.list().length, 4);
  level = world;
  await wait(600);

  (window as any).finish = () => {
    pog.destroy();
    equal("destroy puts render() back", renderer.render === originalRender, true);
    pog.flush();
    const n = total.metrics.get("drawCalls")!.samples.size;
    frame();
    pog.flush();
    equal("nothing is recorded after destroy", total.metrics.get("drawCalls")!.samples.size, n);
    renderer.setAnimationLoop(null);
  };
}
