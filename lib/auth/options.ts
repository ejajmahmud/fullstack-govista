import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { env } from "@/lib/env";
import { Db } from "@/lib/db/client";
import { User } from "@/lib/db/models";
import type { UserRole, UserStatus } from "@/lib/db/models";

class AuthService {
  static async authorize(email: string, password: string) {
    await Db.connect();
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return null;

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return null;

    if (user.status === "pending_activation") {
      throw new Error("ACCOUNT_PENDING_ACTIVATION");
    }
    if (user.status === "suspended") {
      throw new Error("ACCOUNT_SUSPENDED");
    }

    user.lastLoginAt = new Date();
    await user.save();

    return {
      id: String(user._id),
      email: user.email,
      name: user.fullName,
      role: user.role,
      status: user.status,
    };
  }
}

export const authOptions: NextAuthOptions = {
  secret: env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        return AuthService.authorize(credentials.email, credentials.password);
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.userId = user.id;
        token.role = (user as { role: UserRole }).role;
        token.status = (user as { status: UserStatus }).status;
        token.statusFreshAt = Date.now();
      }

      // Periodic refresh: re-read role + status from DB when the cached value
      // is older than STALE_AFTER_MS. Keeps session in sync with admin actions
      // (KYC approve, suspend, password reset) without forcing user re-login.
      const STALE_AFTER_MS = 30_000;
      const lastFresh =
        typeof token.statusFreshAt === "number" ? token.statusFreshAt : 0;
      const isStale = Date.now() - lastFresh > STALE_AFTER_MS;
      const manualUpdate = trigger === "update";

      if (token.userId && (isStale || manualUpdate)) {
        try {
          await Db.connect();
          const fresh = await User.findById(token.userId)
            .select("role status")
            .lean();
          if (fresh) {
            token.role = fresh.role;
            token.status = fresh.status;
            token.statusFreshAt = Date.now();
          }
        } catch {
          // best-effort — leave token as-is on DB error
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && token.userId) {
        session.user.id = token.userId as string;
        session.user.role = token.role as UserRole;
        session.user.status = token.status as UserStatus;
      }
      return session;
    },
  },
};
