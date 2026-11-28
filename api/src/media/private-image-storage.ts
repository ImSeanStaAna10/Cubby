import { createClient } from "@supabase/supabase-js";
import type { SupabaseAuthConfig } from "../config/env.js";
import { RequestError } from "../middleware/errors.js";

export type PrivateImageStorage = {
  upload: (path: string, image: Buffer) => Promise<void>;
  sign: (path: string) => Promise<string>;
  remove: (path: string) => Promise<void>;
  removeMany: (paths: string[]) => Promise<void>;
};

export type PrivateImageStorageFactory = (
  accessToken: string,
) => PrivateImageStorage;

export function createPrivateImageStorage(
  { url, publishableKey }: SupabaseAuthConfig,
  bucket: string,
  unavailableMessage: string,
): PrivateImageStorageFactory {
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
    const images = storage.from(bucket);
    async function removeMany(paths: string[]) {
      for (let offset = 0; offset < paths.length; offset += 100) {
        const { error } = await images.remove(
          paths.slice(offset, offset + 100),
        );
        if (error) throw new RequestError(503, unavailableMessage);
      }
    }

    return {
      async upload(path, image) {
        const { error } = await images.upload(path, image, {
          contentType: "image/webp",
          cacheControl: "60",
        });
        if (error) throw new RequestError(503, unavailableMessage);
      },
      async sign(path) {
        const { data, error } = await images.createSignedUrl(path, 300);
        if (error) throw new RequestError(503, unavailableMessage);
        return data.signedUrl;
      },
      remove: (path) => removeMany([path]),
      removeMany,
    };
  };
}
