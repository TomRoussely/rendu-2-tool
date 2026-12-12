import { FLOW_PARAMS, RADIAL_PARAMS, validParams } from "./engines/params";
import type { Settings } from "./types";
export type History = {
  past: Settings[];
  present: Settings;
  future: Settings[];
};
export type Action =
  | { type: "set"; value: Settings }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "restore"; value: Settings };
export function historyReducer(state: History, action: Action): History {
  if (action.type === "restore")
    return { past: [], present: action.value, future: [] };
  if (action.type === "set") {
    if (JSON.stringify(state.present) === JSON.stringify(action.value))
      return state;
    return {
      past: [...state.past.slice(-79), state.present],
      present: action.value,
      future: [],
    };
  }
  if (action.type === "undo" && state.past.length)
    return {
      past: state.past.slice(0, -1),
      present: state.past.at(-1)!,
      future: [state.present, ...state.future],
    };
  if (action.type === "redo" && state.future.length)
    return {
      past: [...state.past, state.present],
      present: state.future[0],
      future: state.future.slice(1),
    };
  return state;
}
export function validSettings(
  value: unknown,
  defaults: Settings,
): Settings | null {
  if (!value || typeof value !== "object") return null;
  const stored = value as Record<string, unknown>;
  // Migrate existing v2 settings without resetting metadata, colors or composition.
  const v: Record<string, unknown> = {
    smoothing: defaults.smoothing,
    thickness: defaults.thickness,
    distortion: defaults.distortion,
    orientation: defaults.orientation,
    font: defaults.font,
    typeScale: defaults.typeScale,
    secondary: defaults.secondary,
    // Text used to share the main colour.
    typeColor: stored.foreground,
    colorMode: defaults.colorMode,
    weight: defaults.weight,
    tracking: defaults.tracking,
    align: defaults.align,
    titlePosition: defaults.titlePosition,
    titleMode: defaults.titleMode,
    notes: defaults.notes,
    showData: defaults.showData,
    landscape: defaults.landscape,
    customWidth: defaults.customWidth,
    customHeight: defaults.customHeight,
    dpi: defaults.dpi,
    radial: defaults.radial,
    flow: defaults.flow,
    ...stored,
  };
  const radial = validParams(v.radial, RADIAL_PARAMS),
    flow = validParams(v.flow, FLOW_PARAMS);
  if (!radial || !flow) return null;
  v.radial = radial;
  v.flow = flow;
  for (const k of Object.keys(defaults) as (keyof Settings)[])
    if (typeof v[k] !== typeof defaults[k]) return null;
  if (
    ![
      "radial-cut",
      "flow-distort",
      "raw",
      "radial",
      "flow",
      "type",
      "rings",
    ].includes(v.preset as string) ||
    !["square", "portrait", "a4", "a3", "a2", "custom"].includes(
      v.format as string,
    ) ||
    !["mono", "duo", "multi"].includes(v.colorMode as string) ||
    !["left", "center", "right"].includes(v.align as string) ||
    !["auto", "top", "middle", "bottom"].includes(v.titlePosition as string) ||
    !["cut", "over"].includes(v.titleMode as string)
  )
    return null;
  if (
    !["horizontal", "vertical", "diagonal"].includes(v.orientation as string) ||
    !["Anton", "IBM Plex Mono", "Inter Tight"].includes(v.font as string)
  )
    return null;
  for (const k of [
    "background",
    "foreground",
    "accent",
    "secondary",
    "typeColor",
  ])
    if (!/^#[0-9a-f]{6}$/i.test(v[k] as string)) return null;
  const bounds: Record<string, [number, number]> = {
    seed: [0, 1000000],
    intensity: [0, 1.5],
    density: [0, 1],
    scale: [0.5, 1.5],
    grain: [0, 0.6],
    spacing: [0, 1],
    smoothing: [0, 1],
    thickness: [0.25, 4],
    distortion: [0, 1],
    typeScale: [0.6, 1.4],
    weight: [100, 900],
    tracking: [-0.08, 0.4],
    customWidth: [50, 900],
    customHeight: [50, 900],
    dpi: [72, 300],
  };
  for (const [k, [min, max]] of Object.entries(bounds))
    if (
      !Number.isFinite(v[k]) ||
      (v[k] as number) < min ||
      (v[k] as number) > max
    )
      return null;
  for (const [k, max] of Object.entries({
    title: 60,
    artist: 38,
    subtitle: 64,
    genre: 24,
    notes: 80,
    date: 10,
  }))
    if ((v[k] as string).length > max) return null;
  if (v.date && !/^\d{4}-\d{2}-\d{2}$/.test(v.date as string)) return null;
  return Object.fromEntries(
    Object.keys(defaults).map((k) => [k, v[k]]),
  ) as Settings;
}
