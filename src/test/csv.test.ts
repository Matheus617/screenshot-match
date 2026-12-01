import { describe, it, expect } from "vitest";
import { toCsv } from "@/lib/csv";
describe("toCsv", () => {
  it("escapes separators, quotes and formulas", () => {
    expect(toCsv(["a", "b"], [["x;y", '=SOMA(1)'], ['di"z', null]])).toBe(
      '\uFEFFa;b\r\n"x;y";\'=SOMA(1)\r\n"di""z";',
    );
  });
});
