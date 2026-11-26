import type { Request, Response } from "express";
import type { AuthLocals } from "../../middleware/auth.js";

export function getCurrentUser(
  _request: Request,
  response: Response<unknown, AuthLocals>,
) {
  response.status(200).json(response.locals.authUser);
}
