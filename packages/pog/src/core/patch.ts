/**
 * Replace `obj[key]` with a wrapper and return the undo. If something else has
 * wrapped the method since, undoing would drop that wrapper too, so the method
 * is left in place; `isActive()` then tells our wrapper to only pass through.
 */
export function patchMethod<T extends object, K extends keyof T>(
  obj: T,
  key: K,
  wrap: (original: T[K], isActive: () => boolean) => T[K],
): () => void {
  const own = Object.prototype.hasOwnProperty.call(obj, key);
  const original = obj[key];
  let active = true;
  const wrapped = wrap(original, () => active);
  obj[key] = wrapped;
  return () => {
    active = false;
    if (obj[key] !== wrapped) return;
    if (own) obj[key] = original;
    else delete obj[key];
  };
}
