import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    /** The account's `User.sessionVersion` at sign-in. */
    sessionVersion?: number;
  }

  interface Session {
    user: {
      id: string;
      sessionVersion?: number;
    } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    sessionVersion?: number;
  }
}
