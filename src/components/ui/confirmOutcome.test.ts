import { describe, expect, it } from "vitest";

import { settleConfirm } from "./confirmOutcome";

describe("settleConfirm", () => {
  it("passes a successful result through", async () => {
    expect(await settleConfirm(async () => ({ ok: true }))).toEqual({ ok: true });
  });

  it("passes a failure and its message through", async () => {
    expect(await settleConfirm(async () => ({ ok: false, error: "Nope." }))).toEqual({
      ok: false,
      error: "Nope.",
    });
  });

  it("turns a rejected action into a failure with a generic message", async () => {
    const result = await settleConfirm(async () => {
      throw new Error("network down");
    });
    expect(result).toEqual({ ok: false, error: "Something went wrong. Try again." });
  });
});
