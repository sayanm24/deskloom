// Draws pointers away from the panel, so sliders and previews stay smooth while a set is made.
import { draw, setOwn, type OwnPic, type Role } from "./cursors";
import type { PointerLook } from "./types";
export type Ask = { own: OwnPic | null } | { id: number; role: Role; look: PointerLook; px: number; ps: (number | undefined)[] };
onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data; if ("own" in q) return setOwn(q.own);
  let hx = 0, hy = 0; const px = new Uint8ClampedArray(q.px * q.px * 4 * q.ps.length); q.ps.forEach((p, i) => { const m = draw(q.role, q.look, q.px, p); px.set(m.img.data, i * q.px * q.px * 4); hx = m.hx; hy = m.hy; });
  (postMessage as (m: unknown, t: Transferable[]) => void)({ id: q.id, px, hx, hy }, [px.buffer]);
};
