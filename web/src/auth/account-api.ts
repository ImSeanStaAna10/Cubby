import axios from "axios";

export type VerifiedAccount = { id: string; email: string };

const api = axios.create({ baseURL: "/api", timeout: 8000 });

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
