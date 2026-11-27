import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/session-context";
import { cabinetApi } from "./cabinets-api";
import type { CabinetListKind } from "./cabinets-api";

const cabinetCache = { staleTime: 30_000, gcTime: 120_000, retry: false };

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

export function useCabinetList(kind: CabinetListKind) {
  const { client, listKey } = useCabinetAccess();
  return useInfiniteQuery({
    ...cabinetCache,
    queryKey: [...listKey, kind],
    queryFn: ({ pageParam, signal }) => client.list(kind, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: ({ nextOffset }) => nextOffset,
  });
}

export function useCabinetDetails(id: string, isOpen = false) {
  const access = useCabinetAccess();
  const detailKey = access.cabinetKey(id);
  const shelvesKey = [...detailKey, "shelves"] as const;
  const photoKey = [...detailKey, "photo"] as const;
  const cabinet = useQuery({
    ...cabinetCache,
    queryKey: detailKey,
    queryFn: ({ signal }) => access.client.read(id, signal),
  });
  const shelves = useQuery({
    ...cabinetCache,
    queryKey: shelvesKey,
    queryFn: ({ signal }) => access.client.shelves(id, signal),
    enabled: isOpen && cabinet.isSuccess,
  });
  const photo = useQuery({
    ...cabinetCache,
    queryKey: photoKey,
    queryFn: ({ signal }) => access.client.photo(id, signal),
    enabled: cabinet.isSuccess,
    staleTime: 60_000,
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
