import type { Request, Response } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { getHealth } from "./health.service.js";

export function healthController(prisma: PrismaClient) {
  return async (_request: Request, response: Response) => {
    const status = await getHealth(prisma);
    response.set("Cache-Control", "no-store");
    response.status(status === "ok" ? 200 : 503).json({ status });
  };
}
