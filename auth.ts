import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { AccountLockedError, CentreSuspendedError, verifyLogin } from "@/lib/server/accounts";

class LockedSignin extends CredentialsSignin {
  code = "locked";
}
class SuspendedSignin extends CredentialsSignin {
  code = "suspended";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 }, // stay logged in for 30 days
  pages: { signIn: "/login" },
  // A wrong password is normal, not a server error; keep the log for real problems.
  logger: {
    error(error) {
      if (error.name === "CredentialsSignin" || (error as { type?: string }).type === "CredentialsSignin") return;
      console.error(error);
    },
  },
  providers: [
    Credentials({
      credentials: { loginId: {}, password: {} },
      async authorize(c) {
        try {
          return await verifyLogin(String(c?.loginId ?? ""), String(c?.password ?? ""));
        } catch (e) {
          if (e instanceof AccountLockedError) throw new LockedSignin();
          if (e instanceof CentreSuspendedError) throw new SuspendedSignin();
          throw e;
        }
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id!;
        token.centreId = (user as { centreId: string }).centreId;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid as string;
      session.user.centreId = token.centreId as string;
      return session;
    },
  },
});
