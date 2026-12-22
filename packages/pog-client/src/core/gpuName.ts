/** The graphics card's name, where the browser gives it. */
export function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string | null {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name: unknown = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  return typeof name === "string" && name ? name : null;
}
