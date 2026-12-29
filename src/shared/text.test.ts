import { describe, expect, test } from "vitest";

import { foldForMatching } from "./text";

describe("foldForMatching", () => {
  test("drops accents and case, and collapses spaces", () => {
    expect(foldForMatching("  PADARIA  São\tJOÃO ")).toBe("padaria sao joao");
  });
});
