import { describe, expect, it } from "vitest";

import { currentEndpoint } from "./currentEndpoint";

const browser = (subscription: { endpoint: string } | null) => ({
  getRegistration: async () => ({ pushManager: { getSubscription: async () => subscription } }),
});

describe("currentEndpoint", () => {
  it("is this browser's push endpoint", async () => {
    expect(await currentEndpoint(browser({ endpoint: "https://push.example/a" }))).toBe(
      "https://push.example/a",
    );
  });

  it("is undefined when there is nothing to remove", async () => {
    expect(await currentEndpoint(browser(null))).toBeUndefined();
    expect(await currentEndpoint({ getRegistration: async () => undefined })).toBeUndefined();
    expect(await currentEndpoint(undefined)).toBeUndefined();
  });

  it("is undefined, not an error, when the browser can't say, so sign-out still happens", async () => {
    const broken = {
      getRegistration: async () => {
        throw new Error("SecurityError");
      },
    };

    expect(await currentEndpoint(broken)).toBeUndefined();
  });
});
