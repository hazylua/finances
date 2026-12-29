import type { ReportParam } from "../reports/ui";
import { t } from "../shared/i18n";
import type { FilterParam } from "../transactions/ui";

export type LinkParam = FilterParam | ReportParam;

export function linkParamNames(params: readonly LinkParam[]): string {
  return params.map((param) => t(`app.linkParams.${param}`)).join(", ");
}
