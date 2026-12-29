import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  type QueryKey,
} from "@tanstack/react-query";
import { isActionError } from "astro:actions";
import { useState, type ReactNode } from "react";

import { appPathOf, appUrl } from "../shared/app-url";

export type QueryRootProps = {
  seed: readonly (readonly [QueryKey, unknown])[];
  children: ReactNode;
};

function sessionEnded(error: unknown): boolean {
  return isActionError(error) && error.code === "UNAUTHORIZED";
}

function signInAgainIfSessionEnded(error: unknown): void {
  if (sessionEnded(error)) {
    const next = `${appPathOf(window.location.pathname) ?? "/"}${window.location.search}`;
    window.location.assign(appUrl(`/login?${new URLSearchParams({ next }).toString()}`));
  }
}

export function QueryRoot({ seed, children }: QueryRootProps) {
  const [client] = useState(() => {
    const created = new QueryClient({
      queryCache: new QueryCache({ onError: signInAgainIfSessionEnded }),
      mutationCache: new MutationCache({ onError: signInAgainIfSessionEnded }),
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          refetchOnWindowFocus: false,
          retry: (failures, error) => !sessionEnded(error) && failures < 3,
        },
      },
    });
    for (const [key, data] of seed) {
      created.setQueryData(key, data);
    }
    return created;
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
