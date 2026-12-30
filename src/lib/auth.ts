import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authenticate } from "@/lib/accounts/login";
import { clientIp } from "@/lib/accounts/rateLimit";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { username: {}, password: {} },
      authorize: ({ username, password }, request) =>
        authenticate(String(username ?? ""), String(password ?? ""), clientIp(request.headers)),
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      // `user` is only present at sign-in.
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
