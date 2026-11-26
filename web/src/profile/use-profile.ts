import { queryOptions, useQuery } from "@tanstack/react-query";

import { useAuth } from "../auth/session-context";
import { getProfile } from "./profile-api";

export function profileQuery(
  userId: string,
  revision: number,
  accessToken: string,
) {
  return queryOptions({
    queryKey: ["profile", userId, revision],
    queryFn: ({ signal }) => getProfile(accessToken, signal),
    retry: false,
    staleTime: 60_000,
    gcTime: 0,
    refetchInterval: (query) => (query.state.data?.avatarUrl ? 240_000 : false),
  });
}

export function useProfile() {
  const { session, revision } = useAuth();
  if (!session) throw new Error("Profile requires a verified session.");
  const options = profileQuery(session.user.id, revision, session.access_token);
  const query = useQuery(options);
  return {
    query,
    queryKey: options.queryKey,
    accessToken: session.access_token,
  };
}
