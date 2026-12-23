import type { ReactNode } from "react";
export const Switch = ({ on, set, label, note }: { on: boolean; set(v: boolean): void; label: string; note?: string }) => (
  <label className="switch"><span>{label}{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>
);
export const Slide = ({ label, v, set, min = 0, max = 1, step = 0.01, show }: { label: string; v: number; set(v: number): void; min?: number; max?: number; step?: number; show?: string }) => (
  <label className="slide"><span>{label}</span><input type="range" {...{ min, max, step }} value={v} style={{ "--p": ((v - min) / (max - min)) * 100 + "%" } as never} onChange={(e) => set(+e.target.value)} /><output>{show ?? Math.round(((v - min) / (max - min)) * 100) + "%"}</output></label>
);
export function Pick<T extends string>({ label, v, set, of }: { label: string; v: T; set(v: T): void; of: readonly (readonly [T, string])[] }) {
  return <div className="pick" role="radiogroup" aria-label={label}><span>{label}</span><div>{of.map(([k, n]) => <button key={k} role="radio" aria-checked={v === k} onClick={() => set(k)}>{n}</button>)}</div></div>;
}
export const Swatches = ({ label, v, set, of }: { label: string; v: string; set(v: string): void; of: readonly string[] }) => (
  <div className="pick"><span>{label}</span><div className="sw">{of.map((c) => <button key={c} aria-label={c} aria-pressed={v === c} style={{ background: c }} onClick={() => set(c)} />)}<input type="color" aria-label="Custom colour" value={/^#[0-9a-f]{6}$/i.test(v) ? v : "#ffffff"} onChange={(e) => set(e.target.value)} /></div></div>
);
export const Group = ({ title, children, side }: { title: string; children: ReactNode; side?: ReactNode }) => <section className="group"><header><h2>{title}</h2>{side}</header>{children}</section>;
