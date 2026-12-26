let next = 1;

/** The one source of entity ids. The renderer keys meshes by id, so an id must never repeat. */
export function nextEntityId(): number {
  return next++;
}
