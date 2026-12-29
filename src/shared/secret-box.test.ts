import { describe, expect, test } from "vitest";

import { createSecretBox } from "./secret-box";

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));

describe("createSecretBox", () => {
  test("opens what it sealed in the same context", async () => {
    const box = await createSecretBox(KEY);
    const sealed = await box.seal("api-key-123", "organizze");

    expect(sealed).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
    expect(sealed).not.toContain("api-key-123");
    expect(await box.open(sealed, "organizze")).toEqual({ ok: true, value: "api-key-123" });
  });

  test("refuses a value sealed for another context or tampered with", async () => {
    const box = await createSecretBox(KEY);
    const sealed = await box.seal("api-key-123", "organizze");

    expect(await box.open(sealed, "other")).toEqual({ ok: false, error: "invalid" });
    expect(await box.open(`${sealed.slice(0, -2)}AA`, "organizze")).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await box.open("not sealed", "organizze")).toEqual({ ok: false, error: "invalid" });
  });

  test("refuses a key that is not 32 bytes", async () => {
    await expect(createSecretBox(btoa("short"))).rejects.toThrow(/32 bytes/);
  });
});
