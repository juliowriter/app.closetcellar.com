/** Render reference photos in ./baseimages: one door-closed and one door-open photo per cellar type, plus the cooling unit. */
import type { CellarType, RefTags } from "../src/domain/types";

const ref = (file: string, title: string, size: CellarType, doorState: "closed" | "open") =>
  ({ file, title, tags: { template: true, size, doorState } as RefTags });

export const REFERENCES: { file: string; title: string; tags: RefTags; flatten?: boolean }[] = [
  ref("small-door-closed.png", "Reference · Small · door closed", "small", "closed"),
  ref("small-door-open.png", "Reference · Small · door open", "small", "open"),
  ref("regular-size-door-closed.png", "Reference · Regular · door closed", "regular", "closed"),
  ref("regular-size-door-open.png", "Reference · Regular · door open", "regular", "open"),
  ref("wide-doors-closed.png", "Reference · Wide · door closed", "wide", "closed"),
  ref("wide-doors-open.png", "Reference · Wide · door open", "wide", "open"),
  ref("ultra-wide-doors-closed.png", "Reference · Ultra-wide · doors closed", "ultrawide", "closed"),
  ref("ultra-wide-doors-open.png", "Reference · Ultra-wide · doors open", "ultrawide", "open"),
  { file: "cooling-unit.png", title: "Reference · Cooling unit", tags: { role: "cooling" }, flatten: true },
];
