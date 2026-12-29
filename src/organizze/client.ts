import { t } from "../shared/i18n";
import { z } from "../shared/zod";

import { err, ok, type Result } from "../shared/result";
import type { ProviderError } from "../sync";

export const ORGANIZZE_API_URL = "https://api.organizze.com.br/rest/v2";

// Organizze refuses requests without a User-Agent naming the app and a contact:
// https://github.com/organizze/api-doc
const USER_AGENT = "hazylua-finances (hazylua@proton.me)";

const DEFAULT_RETRY_MS = 60_000;

export type OrganizzeCredentials = {
  email: string;
  apiKey: string;
};

export type OrganizzeClient = {
  get: <T>(
    path: string,
    schema: z.ZodType<T>,
    params?: Readonly<Record<string, string>>,
  ) => Promise<Result<T, ProviderError>>;
  getAllPages: <T>(
    path: string,
    itemSchema: z.ZodType<T>,
    params?: Readonly<Record<string, string>>,
  ) => Promise<Result<T[], ProviderError>>;
};

export function createOrganizzeClient(
  credentials: OrganizzeCredentials,
  options: { baseUrl?: string; fetch?: typeof fetch; now?: () => Date } = {},
): OrganizzeClient {
  const baseUrl = options.baseUrl ?? ORGANIZZE_API_URL;
  const send = options.fetch ?? fetch;
  const now = options.now ?? (() => new Date());
  const authorization = `Basic ${btoa(`${credentials.email}:${credentials.apiKey}`)}`;

  async function request(url: string): Promise<Result<Response, ProviderError>> {
    let response: Response;
    try {
      response = await send(url, {
        headers: {
          Authorization: authorization,
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
      });
    } catch (cause) {
      console.warn(`Organizze: ${String(cause)}`);
      return err({
        kind: "unavailable",
        detail: t("organizze.failures.noAnswer"),
      });
    }
    if (response.ok) {
      return ok(response);
    }
    await response.body?.cancel();
    switch (response.status) {
      case 401:
      case 403:
        return err({ kind: "needs_reauthorization" });
      case 404:
        return err({ kind: "connection_not_found" });
      case 429:
        return err({ kind: "rate_limited", retryAt: retryAt(response, now()) });
      default:
        return err({ kind: "unavailable", detail: `HTTP ${response.status}` });
    }
  }

  function urlFor(path: string, params: Readonly<Record<string, string>> = {}): string {
    const url = new URL(`${baseUrl}${path}`);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    return url.toString();
  }

  return {
    async get(path, schema, params) {
      const response = await request(urlFor(path, params));
      return response.ok ? parse(response.value, schema) : response;
    },

    async getAllPages(path, itemSchema, params) {
      const items: (typeof itemSchema)["_output"][] = [];
      let next: string | undefined = urlFor(path, params);
      const seen = new Set<string>();
      while (next !== undefined && !seen.has(next)) {
        seen.add(next);
        const response = await request(next);
        if (!response.ok) {
          return response;
        }
        const page = await parse(response.value, z.array(itemSchema));
        if (!page.ok) {
          return page;
        }
        items.push(...page.value);
        next = nextPageUrl(response.value.headers.get("Link"), baseUrl);
      }
      return ok(items);
    },
  };
}

async function parse<T>(
  response: Response,
  schema: z.ZodType<T>,
): Promise<Result<T, ProviderError>> {
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  return parsed.success
    ? ok(parsed.data)
    : err({ kind: "unavailable", detail: t("organizze.failures.unreadable") });
}

export function nextPageUrl(link: string | null, baseUrl: string): string | undefined {
  if (link === null) {
    return undefined;
  }
  for (const part of link.split(",")) {
    const match = /<([^>]+)>\s*;(.*)$/.exec(part.trim());
    if (match?.[1] !== undefined && /\brel="?next"?/.test(match[2] ?? "")) {
      const url = new URL(match[1], baseUrl);
      return url.origin === new URL(baseUrl).origin ? url.toString() : undefined;
    }
  }
  return undefined;
}

function retryAt(response: Response, now: Date): Date {
  const header = response.headers.get("Retry-After");
  const seconds = header === null ? Number.NaN : Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return new Date(now.getTime() + seconds * 1000);
  }
  const date = header === null ? Number.NaN : Date.parse(header);
  return Number.isNaN(date) ? new Date(now.getTime() + DEFAULT_RETRY_MS) : new Date(date);
}
