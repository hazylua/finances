import { describe, expect, test } from "vitest";

import { failedRunCause, syncErrorCause } from "./labels";
import { describeFailure } from "./rules";

describe("sync failure causes", () => {
  test("a stored run gives the same cause as the error it recorded", () => {
    for (const error of [
      { kind: "needs_reauthorization" },
      { kind: "connection_not_found" },
      { kind: "provider_not_configured", providerName: "organizze" },
      { kind: "rate_limited", retryAt: new Date("2026-12-03T13:00:00Z") },
      { kind: "unavailable", detail: "HTTP 503" },
    ] as const) {
      const { detail } = describeFailure(error);
      expect(failedRunCause({ outcome: error.kind, detail })).toBe(syncErrorCause(error));
    }
  });

  test("an outage gives the status the provider answered with", () => {
    expect(syncErrorCause({ kind: "unavailable", detail: "HTTP 503" })).toBe("HTTP 503");
  });
});
