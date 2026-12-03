"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ApiError } from "@/lib/api/errors";

/**
 * TanStack Query provider — the single source of truth for server state. One client per
 * browser session (created lazily so SSR and the client don't share a cache).
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) => {
              // Never retry auth/permission failures; retry transient errors twice.
              if (error instanceof ApiError && [401, 403, 404, 422].includes(error.status)) {
                return false;
              }
              return failureCount < 2;
            }
          },
          mutations: { retry: false }
        }
      })
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
