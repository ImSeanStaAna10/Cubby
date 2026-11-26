import { isAxiosError } from "axios";
import { api } from "../api";

export type Profile = {
  displayName: string | null;
  avatarUrl: string | null;
};

function authorization(accessToken: string) {
  return { Authorization: "Bearer " + accessToken };
}

export async function getProfile(accessToken: string, signal: AbortSignal) {
  const response = await api.get<Profile>("/profile", {
    headers: authorization(accessToken),
    timeout: 15000,
    signal,
  });
  if (
    typeof response.data !== "object" ||
    response.data === null ||
    !("displayName" in response.data) ||
    !("avatarUrl" in response.data)
  ) {
    throw new Error("Invalid profile response.");
  }
  return response.data;
}

export async function saveDisplayName(
  accessToken: string,
  displayName: string | null,
) {
  const response = await api.patch<Pick<Profile, "displayName">>(
    "/profile",
    { displayName },
    { headers: authorization(accessToken), timeout: 15000 },
  );
  return response.data;
}

export async function saveProfileAvatar(
  accessToken: string,
  file: File | null,
) {
  const config = { headers: authorization(accessToken), timeout: 55000 };

  if (file === null) {
    await api.delete("/profile/avatar", config);
    return { avatarUrl: null };
  }

  const body = new FormData();
  body.set("avatar", file);
  const response = await api.put<Pick<Profile, "avatarUrl">>(
    "/profile/avatar",
    body,
    config,
  );
  return response.data;
}

export function profileErrorMessage(error: unknown, fallback: string) {
  if (!isAxiosError<{ error?: { message?: string } }>(error)) return fallback;
  const status = error.response?.status;
  if (status === 401 || status === 403)
    return "Sign in again to update your profile.";
  if (status === 400 || status === 413 || status === 415) {
    return error.response?.data.error?.message ?? fallback;
  }
  return fallback;
}
