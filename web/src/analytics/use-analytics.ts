import { queryOptions } from "@tanstack/react-query";
import { browsingCache } from "../browsing-cache";
import { useEntryScope } from "../entries/use-entries";
import { fetchAnalytics } from "./analytics-api";

export function useAnalyticsOptions() {
  const { accessToken, analyticsKey } = useEntryScope();
  return queryOptions({
    ...browsingCache,
    queryKey: analyticsKey,
    queryFn: ({ signal }) => fetchAnalytics(accessToken, signal),
  });
}
