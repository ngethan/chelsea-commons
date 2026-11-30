import { db, schema } from "@/db";
import { invitedUser, user } from "@/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { and, eq, isNull, sql } from "drizzle-orm";
import { NOT_INVITED } from "./auth-codes";
import { appBaseUrl } from "./base-url";
import { type Role, isRole } from "./roles";

const ERROR_URL = "/sign-in";

export async function rosterRole(email: string): Promise<Role | null> {
	const rows = await db()
		.select({ role: invitedUser.role })
		.from(invitedUser)
		.where(
			and(
				eq(sql`lower(${invitedUser.email})`, email.trim().toLowerCase()),
				isNull(invitedUser.revokedAt),
			),
		)
		.limit(1);
	const role = rows[0]?.role;
	return isRole(role) ? role : null;
}

function createAuth() {
	const secret = process.env.BETTER_AUTH_SECRET;
	if (!secret && process.env.NODE_ENV === "production") {
		throw new Error("BETTER_AUTH_SECRET must be set in production.");
	}

	return betterAuth({
		database: drizzleAdapter(db(), {
			provider: "pg",
			schema,
			transaction: false,
		}),
		secret: secret ?? "chelsea-commons-dev-secret-not-for-production",
		baseURL: appBaseUrl(),

		emailAndPassword: {
			enabled: true,
			requireEmailVerification: false,
			minPasswordLength: 8,
		},

		socialProviders: {
			google: {
				clientId: process.env.GOOGLE_CLIENT_ID ?? "",
				clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
			},
		},

		user: {
			validateUserInfo: async ({ user }) => {
				const email = typeof user.email === "string" ? user.email : "";
				if (await rosterRole(email)) return;
				return {
					error: NOT_INVITED,
					errorDescription: "That account is not on the list.",
				};
			},
		},

		session: {
			expiresIn: 60 * 60 * 24 * 7,
			updateAge: 60 * 60 * 24,
		},

		databaseHooks: {
			session: {
				create: {
					before: async (session) => {
						const rows = await db()
							.select({ email: user.email })
							.from(user)
							.where(eq(user.id, session.userId))
							.limit(1);

						const email = rows[0]?.email;
						if (email && (await rosterRole(email))) return;

						throw new APIError("FORBIDDEN", {
							message: "That account is not on the list.",
							code: NOT_INVITED,
						});
					},
				},
			},
		},

		onAPIError: { errorURL: ERROR_URL },

		plugins: [tanstackStartCookies()],
	});
}

let instance: ReturnType<typeof createAuth> | null = null;

export function auth() {
	if (!instance) {
		instance = createAuth();
	}
	return instance;
}

export type Session = ReturnType<typeof createAuth>["$Infer"]["Session"];
