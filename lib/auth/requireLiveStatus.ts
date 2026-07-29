import type { GetServerSidePropsContext } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth/options";
import { Db } from "@/lib/db/client";
import { User, type UserStatus, type UserRole } from "@/lib/db/models";
import { UserStatusMachine } from "@/lib/status/machine";
import { PermissionMatrix } from "@/lib/auth/permissions";

type Route = Parameters<typeof UserStatusMachine.canAccess>[0];

export type LiveUser = {
  id: string;
  email: string;
  /** Mirrors NextAuth's session.user.name (which is populated from fullName) */
  name: string;
  role: UserRole;
  status: UserStatus;
};

type Result =
  | { redirect: { destination: string; permanent: false } }
  | { ok: true; user: LiveUser };

/**
 * Read the user's CURRENT status from the database (not the JWT session) and
 * gate the page accordingly. Solves the redirect-loop problem where one page
 * reads stale JWT status and bounces to a target page that reads fresh DB
 * status — they would disagree and ping-pong forever.
 *
 * Always pair with `if ("redirect" in result) return result;` at the top of
 * `getServerSideProps`.
 */
export async function requireLiveStatus(
  ctx: GetServerSidePropsContext,
  route: Route
): Promise<Result> {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (!session?.user?.id) {
    return { redirect: { destination: "/login", permanent: false } };
  }

  await Db.connect();
  const user = await User.findById(session.user.id)
    .select("status email fullName role")
    .lean();
  if (!user) {
    return { redirect: { destination: "/login", permanent: false } };
  }

  const liveRole = user.role as UserRole;
  if (liveRole !== "user") {
    return {
      redirect: { destination: PermissionMatrix.landingRoute(liveRole), permanent: false },
    };
  }

  const liveStatus = user.status as UserStatus;
  if (!UserStatusMachine.canAccess(route, liveStatus)) {
    return {
      redirect: {
        destination: UserStatusMachine.nextRoute(liveStatus),
        permanent: false,
      },
    };
  }

  return {
    ok: true,
    user: {
      id: String(user._id),
      email: user.email,
      name: user.fullName,
      role: user.role as UserRole,
      status: liveStatus,
    },
  };
}
