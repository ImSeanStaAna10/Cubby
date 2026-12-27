import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";
import { useAuth } from "../auth/session-context";
import { browsingCache } from "../browsing-cache";
import { cabinetApi } from "./cabinets-api";
import type { Cabinet, CabinetListKind, CabinetPage } from "./cabinets-api";

export function useCabinetAccess() {
  const { session, revision } = useAuth();
  if (!session) throw new Error("Cabinets require a verified session.");

  return {
    client: cabinetApi(session.access_token),
    listKey: ["cabinets", session.user.id, revision, "list"] as const,
    cabinetKey: (id: string) =>
      ["cabinets", session.user.id, revision, "detail", id] as const,
  };
}

export function useCabinetListOptions(kind: CabinetListKind) {
  const { client, listKey } = useCabinetAccess();
  return infiniteQueryOptions({
    ...browsingCache,
    queryKey: [...listKey, kind],
    queryFn: ({ pageParam, signal }) => client.list(kind, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ nextOffset }) => nextOffset,
  });
}

export function useCabinetList(kind: CabinetListKind) {
  return useInfiniteQuery(useCabinetListOptions(kind));
}

export function useCabinetDetails(id: string, isOpen = false) {
  const access = useCabinetAccess();
  const cache = useQueryClient();
  const detailKey = access.cabinetKey(id);
  const shelvesKey = [...detailKey, "shelves"] as const;
  const photoKey = [...detailKey, "photo"] as const;
  const cabinet = useQuery<Cabinet>({
    ...browsingCache,
    queryKey: detailKey,
    queryFn: ({ signal }) => access.client.read(id, signal),
    placeholderData: () =>
      cache
        .getQueryData<InfiniteData<CabinetPage>>([...access.listKey, "active"])
        ?.pages.find((page) => page.items.some((item) => item.id === id))
        ?.items.find((item) => item.id === id),
  });
  const shelves = useCabinetShelves(access, id, isOpen && cabinet.isSuccess);
  const photo = useQuery({
    queryKey: photoKey,
    queryFn: ({ signal }) => access.client.photo(id, signal),
    enabled: cabinet.isSuccess,
    staleTime: 60_000,
    gcTime: 120_000,
    retry: false,
    refetchInterval: (query) => (query.state.data?.photoUrl ? 240_000 : false),
  });
  return {
    ...access,
    detailKey,
    shelvesKey,
    photoKey,
    cabinet,
    shelves,
    photo,
  };
}

export function useCabinetShelves(
  { cabinetKey, client }: ReturnType<typeof useCabinetAccess>,
  id: string,
  enabled: boolean,
) {
  return useQuery({
    ...browsingCache,
    queryKey: [...cabinetKey(id), "shelves"],
    queryFn: ({ signal }) => client.shelves(id, signal),
    enabled,
  });
}
