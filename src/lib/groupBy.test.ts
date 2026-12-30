import { describe, expect, it } from "vitest";

import { groupBy } from "./groupBy";

describe("groupBy", () => {
  it("collects items under their key, keeping first-seen key order and item order", () => {
    const grouped = groupBy(["apple", "avocado", "banana", "cherry", "blueberry"], (word) => word[0]);

    expect([...grouped]).toEqual([
      ["a", ["apple", "avocado"]],
      ["b", ["banana", "blueberry"]],
      ["c", ["cherry"]],
    ]);
  });

  it("is empty for no items", () => {
    expect(groupBy([], () => "x").size).toBe(0);
  });
});
