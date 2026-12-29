import { expect, test, type APIRequestContext, type APIResponse } from "@playwright/test";
import { parse } from "devalue";

function callAction(
  request: APIRequestContext,
  name: string,
  input: unknown,
): Promise<APIResponse> {
  return request.post(`/finances/_actions/${name}`, {
    data: input,
    headers: { Accept: "application/json" },
  });
}

test("the monthly cash flow action reports the seeded sample data", async ({ request }) => {
  const response = await callAction(request, "reports.monthlyCashFlow", {});

  expect(response.status()).toBe(200);
  const rows: unknown = parse(await response.text());
  expect(rows).toEqual([
    {
      currency: "BRL",
      month: "2026-11",
      income: { amount: 513_724n, currency: "BRL" },
      expenses: { amount: 294_474n, currency: "BRL" },
      net: { amount: 219_250n, currency: "BRL" },
    },
    {
      currency: "BRL",
      month: "2026-12",
      income: { amount: 500_000n, currency: "BRL" },
      expenses: { amount: 6_790n, currency: "BRL" },
      net: { amount: 493_210n, currency: "BRL" },
    },
  ]);
});

test("an action rejects input that fails its schema", async ({ request }) => {
  const response = await callAction(request, "reports.monthlyCashFlow", { from: "06/11/2026" });

  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({
    type: "AstroActionInputError",
    fields: { from: [expect.any(String)] },
  });
});

test("a flow's expected failure comes back as an action error", async ({ request }) => {
  const name = `E2E ${crypto.randomUUID()}`;
  const created = await callAction(request, "categories.create", { name, kind: "expense" });
  const duplicate = await callAction(request, "categories.create", { name, kind: "expense" });

  expect(created.status()).toBe(200);
  expect(duplicate.status()).toBe(409);
  expect(await duplicate.json()).toMatchObject({
    code: "CONFLICT",
    message: `A category named "${name}" already exists.`,
  });
});
