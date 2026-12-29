import { spawnSync } from "node:child_process";

import { beforeAll, describe, expect, it } from "vitest";

import { hashPassword } from "./password";

const password = "correct horse battery staple";
let hash: string;

beforeAll(async () => {
  hash = await hashPassword(password);
});

function check(input: string, passwordHash: string | undefined) {
  return spawnSync(process.execPath, ["--import", "tsx", "scripts/hash-check.ts"], {
    encoding: "utf8",
    input,
    env: { ...process.env, AUTH_PASSWORD_HASH: passwordHash },
  });
}

describe("auth:hash-check", () => {
  it("accepts a matching piped password", () => {
    const result = check(`${password}\r\n`, hash);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Password matches.");
  });

  it("rejects a mismatched password", () => {
    const result = check("wrong password\n", hash);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Password does not match.");
  });

  it.each([undefined, "not a hash"])("reports a missing or invalid hash", (passwordHash) => {
    const result = check(password, passwordHash);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("AUTH_PASSWORD_HASH is missing or invalid.");
  });
});
