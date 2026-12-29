import { t } from "../shared/i18n";
import type { RecordedSyncError } from "./rules";
import type { SyncError, SyncRun } from "./types";

export function syncErrorCause(error: SyncError): string {
  switch (error.kind) {
    case "unknown_connection":
      return t("sync.causes.connectionRemoved");
    case "superseded":
      return t("sync.causes.superseded");
    case "unavailable":
      return failedRunCause({ outcome: error.kind, detail: error.detail });
    default:
      return failedRunCause({ outcome: error.kind, detail: null });
  }
}

export function failedRunCause(run: {
  outcome: RecordedSyncError["kind"];
  detail: SyncRun["detail"];
}): string {
  switch (run.outcome) {
    case "rate_limited":
      return t("sync.causes.rateLimited");
    case "needs_reauthorization":
      return t("sync.causes.refused");
    case "connection_not_found":
      return t("sync.causes.connectionMissing");
    case "provider_not_configured":
      return t("sync.causes.keyUnreadable");
    case "unavailable":
      return run.detail ?? run.outcome;
  }
}
