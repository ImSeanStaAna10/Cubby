import type { Request, Response } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { AuthLocals } from "../../middleware/auth.js";
import { RequestError } from "../../middleware/errors.js";
import { getAnalyticsSummary } from "./analytics.service.js";

export function analyticsController(prisma: PrismaClient) {
  return async (request: Request, response: Response<unknown, AuthLocals>) => {
    if (Object.keys(request.query).length > 0) {
      throw new RequestError(
        400,
        "Analytics does not accept query parameters.",
      );
    }
    response.json(
      await getAnalyticsSummary(prisma, response.locals.authUser.id),
    );
  };
}
