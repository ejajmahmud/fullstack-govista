import type { GetServerSidePropsContext, NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import type { UserRole, UserStatus } from "@/lib/db/models";
import { PermissionMatrix, type Permission } from "@/lib/auth/permissions";

export type ApiHandler = (
  req: NextApiRequest,
  res: NextApiResponse,
  session: Session
) => Promise<void> | void;

export class AuthGuards {
  static async getSession(
    reqOrCtx: NextApiRequest | GetServerSidePropsContext["req"],
    res: NextApiResponse | GetServerSidePropsContext["res"]
  ): Promise<Session | null> {
    return getServerSession(reqOrCtx as NextApiRequest, res as NextApiResponse, authOptions);
  }

  static withAuth(handler: ApiHandler) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      const session = await this.getSession(req, res);
      if (!session?.user) {
        res.status(401).json({ ok: false, error: { code: "UNAUTHENTICATED", message: "Sign in required" } });
        return;
      }
      return handler(req, res, session);
    };
  }

  static withRole(role: UserRole, handler: ApiHandler) {
    return this.withAuth(async (req, res, session) => {
      if (session.user.role !== role) {
        res.status(403).json({ ok: false, error: { code: "FORBIDDEN", message: "Insufficient role" } });
        return;
      }
      return handler(req, res, session);
    });
  }

  static withPermission(permission: Permission, handler: ApiHandler) {
    return this.withAuth(async (req, res, session) => {
      if (!PermissionMatrix.can(session.user.role, permission)) {
        res.status(403).json({ ok: false, error: { code: "FORBIDDEN", message: "Insufficient permission" } });
        return;
      }
      return handler(req, res, session);
    });
  }

  static withStatus(allowed: UserStatus[], handler: ApiHandler) {
    return this.withAuth(async (req, res, session) => {
      if (!allowed.includes(session.user.status)) {
        res.status(403).json({
          ok: false,
          error: { code: "STATUS_NOT_ALLOWED", message: `Current status (${session.user.status}) cannot access this resource` },
        });
        return;
      }
      return handler(req, res, session);
    });
  }
}
