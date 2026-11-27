import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { RequestError } from "../../middleware/errors.js";
import type { AuthLocals } from "../../middleware/auth.js";
import type {
  PrivateImageStorage,
  PrivateImageStorageFactory,
} from "../../media/private-image-storage.js";

export function createProfileService(
  prisma: PrismaClient,
  makeStorage?: PrivateImageStorageFactory,
) {
  function storageFor(accessToken: string) {
    if (!makeStorage)
      throw new RequestError(503, "Avatar storage is unavailable.");
    return makeStorage(accessToken);
  }

  async function removeUnusedAvatar(
    storage: PrivateImageStorage,
    path: string,
  ) {
    try {
      await storage.remove(path);
    } catch {
      console.error("Could not remove unused profile avatar:", path);
    }
  }

  async function setAvatar(userId: string, avatarPath: string | null) {
    return prisma.$transaction(
      async (tx) => {
        // The upsert takes a row lock before reading the old avatar path.
        const previous = await tx.appUser.upsert({
          where: { id: userId },
          create: { id: userId },
          update: { updatedAt: new Date() },
          select: { avatarPath: true },
        });
        await tx.appUser.update({
          where: { id: userId },
          data: { avatarPath },
        });
        return previous.avatarPath;
      },
      {
        // Fresh connections to the hosted pooler can take over two seconds.
        maxWait: 10000,
        timeout: 15000,
      },
    );
  }

  async function removeFailedUpload(
    storage: PrivateImageStorage,
    userId: string,
    path: string,
  ) {
    try {
      // A lost database response does not prove that the transaction rolled back.
      const saved = await prisma.appUser.findUnique({
        where: { id: userId },
        select: { avatarPath: true },
      });
      if (saved?.avatarPath !== path) await removeUnusedAvatar(storage, path);
    } catch {
      console.error(
        "Could not check profile avatar after a failed save:",
        path,
      );
    }
  }

  return {
    async read({ authUser, accessToken }: AuthLocals) {
      const profile = await prisma.appUser.findUnique({
        where: { id: authUser.id },
        select: { displayName: true, avatarPath: true },
      });
      return {
        displayName: profile?.displayName ?? null,
        avatarUrl: profile?.avatarPath
          ? await storageFor(accessToken).sign(profile.avatarPath)
          : null,
      };
    },

    async saveName({ authUser }: AuthLocals, displayName: string | null) {
      return prisma.appUser.upsert({
        where: { id: authUser.id },
        create: { id: authUser.id, displayName },
        update: { displayName },
        select: { displayName: true },
      });
    },

    async uploadAvatar({ authUser, accessToken }: AuthLocals, image: Buffer) {
      const storage = storageFor(accessToken);
      const path = authUser.id + "/" + randomUUID() + ".webp";
      let avatarUrl: string;
      try {
        await storage.upload(path, image);
        avatarUrl = await storage.sign(path);
      } catch (error) {
        await removeUnusedAvatar(storage, path);
        throw error;
      }

      let previous: string | null;
      try {
        previous = await setAvatar(authUser.id, path);
      } catch (error) {
        await removeFailedUpload(storage, authUser.id, path);
        throw error;
      }
      if (previous) await removeUnusedAvatar(storage, previous);
      return { avatarUrl };
    },

    async clearAvatar({ authUser, accessToken }: AuthLocals) {
      const storage = storageFor(accessToken);
      const previous = await setAvatar(authUser.id, null);
      if (previous) await removeUnusedAvatar(storage, previous);
    },
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;
