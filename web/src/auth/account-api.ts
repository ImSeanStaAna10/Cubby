import { api } from "../api";

export type VerifiedAccount = { id: string; email: string };

export async function getCurrentAccount(
  accessToken: string,
  signal: AbortSignal,
) {
  const response = await api.get<VerifiedAccount>("/auth/me", {
    headers: { Authorization: "Bearer " + accessToken },
    signal,
  });
  return response.data;
}
