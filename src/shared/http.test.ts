import { describe, expect, test } from "vitest";

import { readBodyWithLimit } from "./http";

function post(body: string, headers?: Record<string, string>): Request {
  return new Request("http://localhost/hook", {
    method: "POST",
    body,
    ...(headers && { headers }),
  });
}

describe("readBodyWithLimit", () => {
  test("returns the body as text", async () => {
    expect(await readBodyWithLimit(post('{"ação":1}'), 100)).toBe('{"ação":1}');
  });

  test("gives up on a body larger than the limit", async () => {
    expect(await readBodyWithLimit(post("x".repeat(101)), 100)).toBe(undefined);
  });

  test("trusts a Content-Length that is already over the limit", async () => {
    expect(await readBodyWithLimit(post("{}", { "Content-Length": "5000" }), 100)).toBe(undefined);
  });

  test("reads an empty body", async () => {
    expect(await readBodyWithLimit(new Request("http://localhost/hook"), 100)).toBe("");
  });
});
