import { createClient } from "@supabase/supabase-js";
import type { SupabaseAuthConfig } from "../../config/env.js";
import { RequestError } from "../../middleware/errors.js";

export type AvatarStorage = {
  upload: (path: string, image: Buffer) => Promise<void>;
  sign: (path: string) => Promise<string>;
  remove: (path: string) => Promise<void>;
};

export type AvatarStorageFactory = (accessToken: string) => AvatarStorage;

export function createSupabaseAvatarStorage({
  url,
  publishableKey,
}: SupabaseAuthConfig): AvatarStorageFactory {
  return (accessToken) => {
    const { storage } = createClient(url, publishableKey, {
      accessToken: async () => accessToken,
      global: {
        fetch: (input, init) => {
          const timeout = AbortSignal.timeout(7000);
          const signal = init?.signal
            ? AbortSignal.any([init.signal, timeout])
            : timeout;
          return fetch(input, { ...init, signal });
        },
      },
    });
    const avatars = storage.from("profile-avatars");

    return {
      async upload(path, image) {
        const { error } = await avatars.upload(path, image, {
          contentType: "image/webp",
          cacheControl: "60",
        });
        if (error)
          throw new RequestError(503, "Avatar storage is unavailable.");
      },
      async sign(path) {
        const { data, error } = await avatars.createSignedUrl(path, 300);
        if (error)
          throw new RequestError(503, "Avatar storage is unavailable.");
        return data.signedUrl;
      },
      async remove(path) {
        const { error } = await avatars.remove([path]);
        if (error)
          throw new RequestError(503, "Avatar storage is unavailable.");
      },
    };
  };
}
