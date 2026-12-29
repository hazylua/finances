import type { APIRoute } from "astro";

import { MODES, setModeCookie } from "../app/appearance";
import { appUrl } from "../shared/app-url";
import { t } from "../shared/i18n";

export const POST: APIRoute = async ({ cookies, request, redirect }) => {
  const form = await request.formData();
  const mode = MODES.find((candidate) => candidate === form.get("mode"));
  if (mode === undefined) {
    return new Response(t("settings.appearance.invalidMode"), { status: 400 });
  }
  setModeCookie(cookies, mode, appUrl(""));
  return redirect(appUrl("/settings"), 303);
};
