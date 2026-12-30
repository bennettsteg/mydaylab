import { describe, expect, it } from "vitest";

import { weekStrip } from "./summary";

const UTC = "UTC";
const NY = "America/New_York";

const due = (iso: string) => ({ dueAt: new Date(iso) });

describe("weekStrip", () => {
  it("lists Monday to Sunday of the current week with the due count per day", () => {
    const strip = weekStrip(
      [
        due("2026-10-27T10:00:00Z"),
        due("2026-10-27T23:59:00Z"),
        due("2026-10-29T23:59:00Z"),
        due("2026-10-30T09:00:00Z"),
        due("2026-10-30T23:59:00Z"),
        due("2026-11-09T23:59:00Z"),
      ],
      new Date("2026-10-26T12:00:00Z"),
      UTC,
    );
    expect(strip.map((d) => d.date)).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
    ]);
    expect(strip.map((d) => d.dayOfMonth)).toEqual([26, 27, 28, 29, 30, 31, 1]);
    expect(strip.map((d) => d.dueCount)).toEqual([0, 2, 0, 1, 2, 0, 0]);
  });

  it("highlights today only", () => {
    const strip = weekStrip([], new Date("2026-10-28T12:00:00Z"), UTC);
    expect(strip.filter((d) => d.isToday).map((d) => d.date)).toEqual(["2026-10-28"]);
  });

  it("starts the week on Monday even when today is Sunday", () => {
    const strip = weekStrip([], new Date("2026-11-01T12:00:00Z"), UTC);
    expect(strip[0].date).toBe("2026-10-26");
    expect(strip[6]).toMatchObject({ date: "2026-11-01", isToday: true });
  });

  it("uses the student's timezone to place today and each due day", () => {
    const sundayNightInNewYork = new Date("2026-10-25T23:00:00-04:00");
    const strip = weekStrip([due("2026-10-25T23:30:00-04:00")], sundayNightInNewYork, NY);
    expect(strip[0].date).toBe("2026-10-19");
    expect(strip[6]).toMatchObject({ date: "2026-10-25", dueCount: 1, isToday: true });
  });

  it("counts work already past due earlier today", () => {
    const strip = weekStrip([due("2026-10-26T08:00:00Z")], new Date("2026-10-26T12:00:00Z"), UTC);
    expect(strip[0].dueCount).toBe(1);
  });
});
