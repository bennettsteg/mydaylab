import { describe, expect, it } from "vitest";

import { isId } from "./ids";

describe("isId", () => {
  it("accepts a non-empty string", () => {
    expect(isId("cm4abc123")).toBe(true);
  });

  it.each([undefined, null, "", 7, {}, { not: "" }, ["cm4abc123"]])("refuses %j", (value) => {
    expect(isId(value)).toBe(false);
  });
});
