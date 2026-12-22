/** Draw calls counted at the WebGL prototypes: what really reached the GPU, whatever POG says. */
export const truth = { calls: 0 };

for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype] as any[]) {
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    const draw = proto[name];
    if (!draw) continue;
    proto[name] = function (...args: unknown[]) {
      truth.calls++;
      return draw.apply(this, args);
    };
  }
}

export type Checks = Array<{ name: string; ok: boolean; got?: unknown }>;
export const checks: Checks = [];

export function check(name: string, ok: boolean, got?: unknown): void {
  checks.push({ name, ok, got });
}

export function equal(name: string, got: unknown, want: unknown): void {
  check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}

export const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Wait for a reading instead of a fixed time: software rendering can be very slow. */
export async function until(ready: () => unknown, timeoutMs = 20000): Promise<void> {
  const end = performance.now() + timeoutMs;
  while (!ready() && performance.now() < end) await wait(100);
}

export function busy(ms: number): void {
  const end = performance.now() + ms;
  while (performance.now() < end) { /* a long frame */ }
}

export function run(test: () => Promise<void>): void {
  test().catch((e) => check("no exception", false, String(e?.stack ?? e))).then(() => { (window as any).done = checks; });
}
