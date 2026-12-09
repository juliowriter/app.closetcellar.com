import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import pt from "../messages/pt.json";
import es from "../messages/es.json";

function keys(o: unknown, prefix = ""): string[] {
  if (typeof o !== "object" || o === null) return [prefix];
  return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("messages", () => {
  it("pt and es have exactly the English keys", () => {
    const base = keys(en).sort();
    expect(keys(pt).sort()).toEqual(base);
    expect(keys(es).sort()).toEqual(base);
  });
});
