import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { db } from "@/db";
import { account, session, user, verification } from "@/db/schema";
import { isEmailInAllowlist } from "./allowlist";

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error(
    "BETTER_AUTH_SECRET is not set. Add it to components/.env."
  );
}

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  throw new Error(
    "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set. Add them to components/.env."
  );
}

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user,
      session,
      account,
      verification,
    },
  }),

  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "student",
        fieldName: "roles",
      },
      isApproved: {
        type: "boolean",
        defaultValue: false,
        fieldName: "isApproved",
      },
      waitlistConsent: {
        type: "boolean",
        defaultValue: false,
        fieldName: "waitlistConsent",
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const approved = isEmailInAllowlist(user.email);
          return {
            data: {
              ...user,
              isApproved: approved,
            },
          };
        },
      },
    },
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
  },

  // Allow Google to auto-link when a user row already exists for the same
  // email (common after local/prod retries). Without this, hosted OAuth
  // redirects to /?error=account_not_linked.
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      // Google-only app; older Neon rows may have emailVerified=false from
      // earlier failed attempts, which would still block linking.
      requireLocalEmailVerified: false,
    },
  },

  trustedOrigins: [
    "http://localhost:3000",
    "https://internly-rvu.vercel.app",
    "https://internly-dun.vercel.app",
  ],

  // nextCookies must be the LAST plugin — it forwards Set-Cookie headers
  // emitted during server actions / route handlers into the Next.js response.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
