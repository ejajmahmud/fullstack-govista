import type { GetServerSidePropsContext } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import type { UserRole, UserStatus } from "@/lib/db/types";
import { PermissionMatrix, type Permission } from "@/lib/auth/permissions";

export interface PermittedViewer {
  id: string;
  role: UserRole;
  status: UserStatus;
  email: string;
  fullName: string;
}

export type PagePermissionResult =
  | { allowed: true; viewer: PermittedViewer }
  | { allowed: false; redirect: { destination: string; permanent: false } };

export class PageGuards {
  static async requirePermission(
    ctx: GetServerSidePropsContext,
    permission: Permission
  ): Promise<PagePermissionResult> {
    const session = await getServerSession(ctx.req, ctx.res, authOptions);
    if (!session?.user?.id) {
      return { allowed: false, redirect: { destination: "/login", permanent: false } };
    }

    await Db.connect();
    const user = await User.findById(session.user.id)
      .select("role status email fullName")
      .lean();
    if (!user) {
      return { allowed: false, redirect: { destination: "/login", permanent: false } };
    }

    const role = user.role as UserRole;
    const status = user.status as UserStatus;

    if (status !== "active") {
      return { allowed: false, redirect: { destination: "/login", permanent: false } };
    }
    if (!PermissionMatrix.can(role, permission)) {
      return {
        allowed: false,
        redirect: { destination: PermissionMatrix.landingRoute(role), permanent: false },
      };
    }

    return {
      allowed: true,
      viewer: {
        id: String(user._id),
        role,
        status,
        email: user.email,
        fullName: user.fullName,
      },
    };
  }
}
