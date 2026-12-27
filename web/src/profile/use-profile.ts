import { queryOptions, useQuery } from "@tanstack/react-query";

import { useAuth } from "../auth/session-context";
import { browsingCache } from "../browsing-cache";
import { getProfile } from "./profile-api";

function useProfileAccess() {
  const { session, revision } = useAuth();
  if (!session) throw new Error("Profile requires a verified session.");
  const accessToken = session.access_token;
  return {
    accessToken,
    options: queryOptions({
      queryKey: ["profile", session.user.id, revision],
      queryFn: ({ signal }) => getProfile(accessToken, signal),
      retry: false,
      staleTime: 60_000,
      gcTime: browsingCache.gcTime,
      refetchInterval: (query) =>
        query.state.data?.avatarUrl ? 240_000 : false,
    }),
  };
}

export function useProfileOptions() {
  return useProfileAccess().options;
}

export function useProfile() {
  const { accessToken, options } = useProfileAccess();
  const query = useQuery(options);
  return { query, queryKey: options.queryKey, accessToken };
}
