import type { Request, RequestHandler } from "express";
import type { Role } from "./access-control";

/** The role is set for every request before any of the routes is executed. */
export type RequestWithRole = Request & { role: Role | null };

export type RoleMiddleware = {
  /** Only the DM has access. */
  dm: RequestHandler;
  /** The DM and the players have access. */
  pc: RequestHandler;
};

export const getRequestRole = (req: Request) => (req as RequestWithRole).role;
