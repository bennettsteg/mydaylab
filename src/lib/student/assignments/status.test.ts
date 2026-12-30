import { describe, expect, it } from "vitest";

import { assignmentStatus, isDueToday } from "./status";

const NY = "America/New_York";
const UTC = "UTC";
const NY_SPRING_FORWARD_2026 = "2026-03-08";

describe("assignmentStatus", () => {
  it("is Overdue once the due instant has passed", () => {
    const now = new Date("2026-03-10T15:00:00Z");
    expect(assignmentStatus(new Date("2026-03-10T14:59:59Z"), now, UTC)).toBe("overdue");
  });

  it("is not Overdue at the exact due instant", () => {
    const now = new Date("2026-03-10T15:00:00Z");
    expect(assignmentStatus(now, now, UTC)).toBe("due-today");
  });

  it("is Due today when later on the same local day", () => {
    const now = new Date("2026-03-10T09:00:00Z");
    expect(assignmentStatus(new Date("2026-03-10T23:59:00Z"), now, UTC)).toBe("due-today");
  });

  it("is Due soon the next local day, even a minute after midnight", () => {
    const now = new Date("2026-03-10T23:59:00Z");
    expect(assignmentStatus(new Date("2026-03-11T00:01:00Z"), now, UTC)).toBe("due-soon");
  });

  it("is Due soon when due exactly 7 days from now", () => {
    const now = new Date("2026-03-10T12:00:00Z");
    expect(assignmentStatus(new Date("2026-03-17T12:00:00Z"), now, UTC)).toBe("due-soon");
  });

  it("is Upcoming when due a millisecond more than 7 days from now", () => {
    const now = new Date("2026-03-10T12:00:00Z");
    expect(assignmentStatus(new Date("2026-03-17T12:00:00.001Z"), now, UTC)).toBe("upcoming");
  });

  it("is Upcoming when due well beyond a week", () => {
    const now = new Date("2026-03-10T12:00:00Z");
    expect(assignmentStatus(new Date("2026-04-30T12:00:00Z"), now, UTC)).toBe("upcoming");
  });

  describe("timezone shifts", () => {
    it("treats 11:59 PM New York time as Due today even though it is already tomorrow in UTC", () => {
      const now = new Date("2026-03-10T22:00:00-04:00");
      const due = new Date("2026-03-10T23:59:00-04:00");
      expect(assignmentStatus(due, now, NY)).toBe("due-today");
      expect(assignmentStatus(due, now, UTC)).toBe("due-today");
    });

    it("draws the same instants on different days in different timezones", () => {
      const now = new Date("2026-03-10T08:00:00-04:00");
      const due = new Date("2026-03-10T22:00:00-04:00");
      expect(assignmentStatus(due, now, NY)).toBe("due-today");
      expect(assignmentStatus(due, now, UTC)).toBe("due-soon");
    });

    it("rolls over local midnight in the user's timezone, not the server's", () => {
      const due = new Date("2026-03-11T00:30:00-04:00");
      expect(assignmentStatus(due, new Date("2026-03-10T23:30:00-04:00"), NY)).toBe("due-soon");
      expect(assignmentStatus(due, new Date("2026-03-11T00:10:00-04:00"), NY)).toBe("due-today");
    });

    it("handles the daylight saving spring-forward day", () => {
      const beforeTheJump = new Date(`${NY_SPRING_FORWARD_2026}T01:30:00-05:00`);
      const lateAfterTheJump = new Date(`${NY_SPRING_FORWARD_2026}T23:59:00-04:00`);
      expect(assignmentStatus(lateAfterTheJump, beforeTheJump, NY)).toBe("due-today");
    });
  });
});

describe("isDueToday", () => {
  it("is true on the same local date and false on neighbouring dates", () => {
    const now = new Date("2026-03-10T15:00:00Z");
    expect(isDueToday(new Date("2026-03-10T00:00:00Z"), now, UTC)).toBe(true);
    expect(isDueToday(new Date("2026-03-10T23:59:59Z"), now, UTC)).toBe(true);
    expect(isDueToday(new Date("2026-03-09T23:59:59Z"), now, UTC)).toBe(false);
    expect(isDueToday(new Date("2026-03-11T00:00:00Z"), now, UTC)).toBe(false);
  });

  it("includes assignments already past due earlier the same local day", () => {
    const now = new Date("2026-03-10T15:00:00Z");
    expect(isDueToday(new Date("2026-03-10T08:00:00Z"), now, UTC)).toBe(true);
  });

  it("uses the given timezone for the local date", () => {
    const now = new Date("2026-03-09T23:00:00-04:00");
    expect(isDueToday(new Date("2026-03-09T21:00:00-04:00"), now, NY)).toBe(true);
    expect(isDueToday(new Date("2026-03-10T01:00:00-04:00"), now, NY)).toBe(false);
  });
});
