import { db } from "@/db";
import { integration } from "@/db/schema";
import { appBaseUrl } from "@/lib/base-url";
import { and, eq } from "drizzle-orm";

export const INTEGRATIONS = {
	gmail: {
		label: "Gmail",
		scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
	},
	sheets: {
		label: "Google Sheets",
		scopes: ["https://www.googleapis.com/auth/drive.file"],
	},
} as const;

export type Provider = keyof typeof INTEGRATIONS;

export const PROVIDERS = Object.keys(INTEGRATIONS) as Provider[];

export function isProvider(value: unknown): value is Provider {
	return typeof value === "string" && value in INTEGRATIONS;
}

const SCOPE_LABEL: Record<string, string> = {
	"https://www.googleapis.com/auth/gmail.readonly": "Read mail",
	"https://www.googleapis.com/auth/drive.file": "Make and edit its own sheets",
};

export function scopeLabel(scope: string): string {
	return SCOPE_LABEL[scope] ?? scope;
}

export function missingScopes(provider: Provider, granted: string[]): string[] {
	return INTEGRATIONS[provider].scopes.filter((s) => !granted.includes(s));
}

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

function credentials() {
	const clientId = process.env.GOOGLE_CLIENT_ID;
	const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
	if (!clientId || !clientSecret) {
		throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set.");
	}
	return { clientId, clientSecret };
}

export function redirectUri(provider: Provider): string {
	return `${appBaseUrl()}/api/integrations/${provider}/callback`;
}

export function authorizationUrl(opts: {
	provider: Provider;
	state: string;
}): string {
	const { clientId } = credentials();
	const url = new URL(AUTH_URL);
	url.searchParams.set("client_id", clientId);
	url.searchParams.set("redirect_uri", redirectUri(opts.provider));
	url.searchParams.set("response_type", "code");
	url.searchParams.set("scope", INTEGRATIONS[opts.provider].scopes.join(" "));
	url.searchParams.set("access_type", "offline");
	url.searchParams.set("prompt", "select_account consent");
	url.searchParams.set("state", opts.state);
	return url.toString();
}

type TokenResponse = {
	access_token: string;
	expires_in: number;
	refresh_token?: string;
	scope?: string;
	token_type: string;
};

async function tokenRequest(
	body: Record<string, string>,
	fetcher: typeof fetch = fetch,
): Promise<TokenResponse> {
	const res = await fetcher(TOKEN_URL, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams(body),
	});
	const json = (await res.json().catch(() => null)) as
		| (TokenResponse & { error?: string; error_description?: string })
		| null;
	if (!res.ok || !json?.access_token) {
		throw new Error(
			`Google token endpoint: ${json?.error ?? res.status} ${json?.error_description ?? ""}`.trim(),
		);
	}
	return json;
}

export async function exchangeCode(provider: Provider, code: string) {
	const { clientId, clientSecret } = credentials();
	const tokens = await tokenRequest({
		code,
		client_id: clientId,
		client_secret: clientSecret,
		redirect_uri: redirectUri(provider),
		grant_type: "authorization_code",
	});
	if (!tokens.refresh_token) {
		throw new Error("Google did not return a refresh token.");
	}
	return {
		accessToken: tokens.access_token,
		accessTokenExpiresAt: expiry(tokens.expires_in),
		refreshToken: tokens.refresh_token,
		scopes: tokens.scope?.split(" ").filter(Boolean) ?? [],
	};
}

function expiry(seconds: number): Date {
	return new Date(Date.now() + seconds * 1000);
}

export async function revoke(token: string): Promise<void> {
	const res = await fetch(REVOKE_URL, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({ token }),
	});
	if (!res.ok && res.status !== 400) {
		throw new Error(`Google revoke endpoint returned ${res.status}.`);
	}
}

export async function gmailProfile(accessToken: string) {
	const res = await fetch(
		"https://gmail.googleapis.com/gmail/v1/users/me/profile",
		{ headers: { authorization: `Bearer ${accessToken}` } },
	);
	if (!res.ok) throw new Error(`Gmail profile returned ${res.status}.`);
	return (await res.json()) as {
		emailAddress: string;
		messagesTotal: number;
		threadsTotal: number;
		historyId: string;
	};
}

export async function accessTokenFor(
	userId: string,
	provider: Provider,
): Promise<string | null> {
	const [row] = await db()
		.select()
		.from(integration)
		.where(
			and(eq(integration.userId, userId), eq(integration.provider, provider)),
		)
		.limit(1);
	if (!row) return null;

	const fresh =
		row.accessToken &&
		row.accessTokenExpiresAt &&
		row.accessTokenExpiresAt.getTime() - Date.now() > 60_000;
	if (fresh) return row.accessToken;

	const tokens = await refreshAccessToken(row.refreshToken);
	await db()
		.update(integration)
		.set({ ...tokens, updatedAt: new Date() })
		.where(eq(integration.id, row.id));
	return tokens.accessToken;
}

export async function refreshAccessToken(
	refreshToken: string,
	fetcher: typeof fetch = fetch,
) {
	const { clientId, clientSecret } = credentials();
	const tokens = await tokenRequest(
		{
			refresh_token: refreshToken,
			client_id: clientId,
			client_secret: clientSecret,
			grant_type: "refresh_token",
		},
		fetcher,
	);
	return {
		accessToken: tokens.access_token,
		accessTokenExpiresAt: expiry(tokens.expires_in),
	};
}
