import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { getSession, type Session } from "./auth";
import type { Role } from "@/lib/generated/prisma/enums";

export function apiError(status: number, message: string, code: string) {
  return NextResponse.json({ error: message, code }, { status });
}

type Handler = (
  session: Session,
  req: NextRequest,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<NextResponse> | NextResponse;

/**
 * Wraps a route handler with session + role checks and a consistent error
 * envelope. 401 when nobody is signed in, 403 when the role is not enough.
 */
export function withRole(minRoles: Role[] | "any", handler: Handler) {
  return async (
    req: NextRequest,
    ctx: { params: Promise<Record<string, string>> },
  ): Promise<NextResponse> => {
    const session = await getSession();
    if (!session) return apiError(401, "Not signed in", "UNAUTHENTICATED");
    if (minRoles !== "any" && !minRoles.includes(session.role)) {
      return apiError(403, "Your role does not allow this action", "FORBIDDEN");
    }
    try {
      return await handler(session, req, ctx);
    } catch (err) {
      if (err instanceof HttpError) return apiError(err.status, err.message, err.code);
      if (typeof err === "object" && err !== null && "code" in err && err.code === "P2002") {
        return apiError(409, "That record already exists", "DUPLICATE");
      }
      console.error(err);
      return apiError(500, err instanceof Error ? err.message : "Something went wrong", "INTERNAL");
    }
  };
}

export async function readJson<T>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Request body must be JSON", "BAD_JSON");
  }
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
  ) {
    super(message);
  }
}
