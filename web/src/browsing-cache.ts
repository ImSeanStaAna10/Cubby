export const browsingCache = {
  staleTime: 2 * 60_000,
  gcTime: 10 * 60_000,
  refetchOnWindowFocus: false,
  retry: false,
} as const;
