import { describe, expect, it } from "vitest";

import { addRow, initialRows, removeRow, rowToSetInput, tickedCount } from "./rows";

const keys = () => {
  let n = 0;
  return () => `new-${++n}`;
};

describe("initialRows", () => {
  it("gives a first-time Exercise one empty draft row", () => {
    expect(initialRows([], [], keys())).toEqual([
      { key: "new-1", setId: null, weight: "", reps: "" },
    ]);
  });

  it("prefills one unticked draft per Set of last time, in order", () => {
    expect(
      initialRows(
        [],
        [
          { weight: 50, reps: 10 },
          { weight: 52.5, reps: 8 },
        ],
        keys(),
      ),
    ).toEqual([
      { key: "new-1", setId: null, weight: "50", reps: "10" },
      { key: "new-2", setId: null, weight: "52.5", reps: "8" },
    ]);
  });

  it("keeps ticked Sets as they were saved and drafts only the rest of last time's rows", () => {
    expect(
      initialRows(
        [{ id: "s1", weight: 55, reps: 9 }],
        [
          { weight: 50, reps: 10 },
          { weight: 52.5, reps: 8 },
        ],
        keys(),
      ),
    ).toEqual([
      { key: "s1", setId: "s1", weight: "55", reps: "9" },
      { key: "new-1", setId: null, weight: "52.5", reps: "8" },
    ]);
  });

  it("shows no extra drafts once today has at least as many Sets as last time", () => {
    expect(
      initialRows(
        [
          { id: "s1", weight: 55, reps: 9 },
          { id: "s2", weight: 55, reps: 8 },
        ],
        [{ weight: 50, reps: 10 }],
        keys(),
      ).map((row) => row.key),
    ).toEqual(["s1", "s2"]);
  });

  it("restores each saved Set as a ticked row, in order", () => {
    expect(
      initialRows(
        [
          { id: "s1", weight: 50, reps: 10 },
          { id: "s2", weight: 52.5, reps: 8 },
        ],
        [],
        keys(),
      ),
    ).toEqual([
      { key: "s1", setId: "s1", weight: "50", reps: "10" },
      { key: "s2", setId: "s2", weight: "52.5", reps: "8" },
    ]);
  });
});

describe("addRow", () => {
  it("adds an unticked draft copying the last row's values, as workout apps do", () => {
    const rows = initialRows([{ id: "s1", weight: 50, reps: 10 }], [], keys());
    expect(addRow(rows, "new-2")).toEqual([
      { key: "s1", setId: "s1", weight: "50", reps: "10" },
      { key: "new-2", setId: null, weight: "50", reps: "10" },
    ]);
  });

  it("adds an empty draft when there is nothing to copy", () => {
    expect(addRow([], "new-1")).toEqual([{ key: "new-1", setId: null, weight: "", reps: "" }]);
  });
});

describe("removeRow", () => {
  it("drops just that row", () => {
    const rows = addRow(initialRows([], [], () => "a"), "b");
    expect(removeRow(rows, "a").map((r) => r.key)).toEqual(["b"]);
  });
});

describe("rowToSetInput", () => {
  it("is what the row saves, with its position in the list", () => {
    const rows = addRow(initialRows([{ id: "s1", weight: 50, reps: 10 }], [], () => "x"), "y");
    expect(rowToSetInput(rows[1], 1)).toEqual({ weight: "50", reps: "10", position: 1 });
  });
});

describe("tickedCount", () => {
  it("counts the rows that are saved Sets", () => {
    const rows = addRow(initialRows([{ id: "s1", weight: 50, reps: 10 }], [], () => "x"), "y");
    expect(tickedCount(rows)).toBe(1);
  });
});
