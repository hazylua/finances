import { isActionError, isInputError } from "astro:actions";

import { t } from "../shared/i18n";

export function failureCause(error: Error): string {
  if (isInputError(error)) return `HTTP ${error.status}`;
  if (!isActionError(error)) return t("shared.noAnswer");
  return error.code === "INTERNAL_SERVER_ERROR" ? `HTTP ${error.status}` : error.message;
}
