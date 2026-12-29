import { test } from "@playwright/test";

import setup from "./global-setup";

test("start from the sample data", async () => {
  await setup();
});
