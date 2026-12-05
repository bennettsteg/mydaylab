import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authenticate } from "@/lib/accounts/login";
import { clientIp } from "@/lib/accounts/rateLimit";

// Username/password sign-in only, for accounts created by `cli/account.ts`. There is no
// database adapter: the session is a JWT in a cookie, encrypted with AUTH_SECRET, so changing
// AUTH_SECRET signs every session out (docs/deployment/accounts.md).
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      // Both ways in end here, the /login form's action and a direct post to
      // /api/auth/callback/credentials, each with the original request's headers, so the
      // attempt limits are applied here (inside authenticate).
      authorize: ({ username, password }, request) =>
        authenticate(String(username ?? ""), String(password ?? ""), clientIp(request.headers)),
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      // `user` is only present at sign-in: remember which sessionVersion this token was
      // issued under.
      if (user) token.sessionVersion = user.sessionVersion;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      session.user.sessionVersion = token.sessionVersion;
      return session;
    },
  },
});
