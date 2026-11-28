import { isAxiosError } from "axios";
import { api } from "../api";
import type { CabinetFinish, CabinetStickerPlacement } from "./CabinetArtwork";

export type CabinetFields = {
  name: string;
  color: string;
  icon: string;
  finish?: CabinetFinish;
  stickers?: CabinetStickerPlacement[];
};
export type Cabinet = Required<CabinetFields> & {
  id: string;
  purgePending?: boolean;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type Shelf = {
  id: string;
  cabinetId: string;
  name: string;
  position: number;
  createdAt: string;
  updatedAt: string;
};
export type CabinetListKind = "active" | "trash";
export type CabinetPage = { items: Cabinet[]; nextOffset: number | null };
type CabinetPhoto = { photoUrl: string | null };

export function cabinetApi(accessToken: string) {
  const config = {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 25000,
  };
  const path = (cabinetId: string) =>
    `/cabinets/${encodeURIComponent(cabinetId)}`;
  const shelfPath = (shelfId: string) =>
    `/shelves/${encodeURIComponent(shelfId)}`;

  return {
    async list(kind: CabinetListKind, offset: number, signal: AbortSignal) {
      const { data } = await api.get<CabinetPage>(
        kind === "trash" ? "/cabinets/trash" : "/cabinets",
        {
          ...config,
          params: { offset, limit: 6 },
          signal,
        },
      );
      if (
        !Array.isArray(data?.items) ||
        (data.nextOffset !== null &&
          (!Number.isSafeInteger(data.nextOffset) || data.nextOffset <= offset))
      ) {
        throw new Error("Invalid cabinet list.");
      }
      return data;
    },
    async read(id: string, signal: AbortSignal) {
      const { data } = await api.get<Cabinet>(path(id), { ...config, signal });
      if (typeof data?.name !== "string" || typeof data.id !== "string")
        throw new Error("Invalid cabinet.");
      return data;
    },
    async create(fields: CabinetFields) {
      const { data } = await api.post<Cabinet>("/cabinets", fields, config);
      return data;
    },
    async update(id: string, fields: CabinetFields) {
      const { data } = await api.patch<Cabinet>(path(id), fields, config);
      return data;
    },
    async photo(id: string, signal: AbortSignal) {
      const { data } = await api.get<CabinetPhoto>(`${path(id)}/photo`, {
        ...config,
        signal,
      });
      if (data?.photoUrl !== null && typeof data?.photoUrl !== "string") {
        throw new Error("Invalid cabinet photo.");
      }
      return data;
    },
    async savePhoto(id: string, file: File | null) {
      const photoPath = `${path(id)}/photo`;
      if (!file) {
        await api.delete(photoPath, config);
        return { photoUrl: null };
      }
      const body = new FormData();
      body.set("photo", file);
      const { data } = await api.put<CabinetPhoto>(photoPath, body, {
        ...config,
        timeout: 55000,
      });
      return data;
    },
    async trash(id: string) {
      await api.delete(path(id), config);
    },
    async restore(id: string) {
      await api.post(
        `/cabinets/trash/${encodeURIComponent(id)}/restore`,
        null,
        config,
      );
    },
    async removePermanently(id: string) {
      await api.delete(`/cabinets/trash/${encodeURIComponent(id)}`, {
        ...config,
        params: { confirm: true },
      });
    },
    async shelves(id: string, signal: AbortSignal) {
      const { data } = await api.get<Shelf[]>(`${path(id)}/shelves`, {
        ...config,
        signal,
      });
      if (!Array.isArray(data)) throw new Error("Invalid shelf list.");
      return data;
    },
    async createShelf(id: string, name: string) {
      await api.post(`${path(id)}/shelves`, { name }, config);
    },
    async renameShelf(id: string, name: string) {
      await api.patch(shelfPath(id), { name }, config);
    },
    async deleteShelf(id: string) {
      await api.delete(shelfPath(id), config);
    },
    async reorder(id: string, shelfIds: string[]) {
      const { data } = await api.put<Shelf[]>(
        `${path(id)}/shelves/order`,
        { shelfIds },
        config,
      );
      return data;
    },
  };
}

export function cabinetErrorStatus(error: unknown) {
  return isAxiosError(error) ? error.response?.status : undefined;
}

export function cabinetErrorMessage(error: unknown, fallback: string) {
  if (!isAxiosError<{ error?: { message?: string } }>(error)) return fallback;
  const status = error.response?.status;
  if (status === 401 || status === 403)
    return "Sign in again to access your cabinets.";
  if (
    status === 400 ||
    status === 404 ||
    status === 409 ||
    status === 413 ||
    status === 415
  ) {
    return error.response?.data?.error?.message ?? fallback;
  }
  return fallback;
}
