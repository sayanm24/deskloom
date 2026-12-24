/** One setting of a scene, shown under its preview. The scene reads it from `f.opts[k]`; `d` must be the scene's own default. */
export type Spec =
  | { k: string; label: string; type: "range"; d: number; min?: number; max?: number; step?: number; show?: (v: number) => string; when?: (o: Record<string, unknown>) => boolean }
  | { k: string; label: string; type: "choice"; d: string; of: [value: string, name: string][]; when?: (o: Record<string, unknown>) => boolean }
  | { k: string; label: string; type: "switch"; d: boolean; note?: string; when?: (o: Record<string, unknown>) => boolean };
export const minutes = (v: number) => (v < 1 ? `${Math.round(v * 60)} s` : `${v} min`);
