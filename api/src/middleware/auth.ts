import type { NextFunction, Request, Response } from "express";
import type {
  AuthenticatedUser,
  VerifyAccessToken,
} from "../modules/auth/auth.service.js";

export type AuthLocals = { authUser: AuthenticatedUser; accessToken: string };

const bearerPattern =
  /^Bearer[ \t]+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i;
//send authorize
function sendUnauthorized(response: Response) {
  response.set("WWW-Authenticate", "Bearer");
  response.status(401).json({
    error: { message: "A valid access token is required." },
  });
}

export function requireAuthenticatedUser(verifyAccessToken: VerifyAccessToken) {
  return async (
    request: Request,
    response: Response<unknown, AuthLocals>,
    next: NextFunction,
  ) => {
    response.set("Cache-Control", "no-store");
    const token = bearerPattern.exec(request.get("authorization") ?? "")?.[1];
    if (!token) {
      sendUnauthorized(response);
      return;
    }

    const verification = await verifyAccessToken(token);
    switch (verification.outcome) {
      case "authenticated":
        response.locals.authUser = verification.user;
        response.locals.accessToken = token;
        next();
        return;
      case "unauthenticated":
        sendUnauthorized(response);
        return;
      case "forbidden":
        response.status(403).json({
          error: { message: "A confirmed email account is required." },
        });
        return;
      case "unavailable":
        response.status(503).json({
          error: { message: "Authentication service unavailable." },
        });
    }
  };
}
