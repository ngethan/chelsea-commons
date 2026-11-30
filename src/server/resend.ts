export const CAMPAIGN_FROM = "Chelsea Commons <hey@chelseacommons.co>";

export const RESEND_BATCH_LIMIT = 100;

export function resendConfigured() {
	return Boolean(process.env.RESEND_API_KEY);
}

export type Outgoing = {
	from: string;
	to: string[];
	subject: string;
	text: string;
	html: string;
	headers?: Record<string, string>;
};

export type ResendOutcome =
	| { ok: true; ids: string[] }
	| {
			ok: false;
			kind:
				| "limited"
				| "refused"
				| "invalid"
				| "busy"
				| "reused"
				| "unreachable";
			message: string;
	  };

const QUOTA: Record<string, string> = {
	daily_quota_exceeded:
		"Resend's daily sending quota is used up. The rest stay queued; resume after midnight UTC.",
	monthly_quota_exceeded:
		"Resend's monthly sending quota is used up. The rest stay queued.",
};

export async function resendPost(
	path: "/emails" | "/emails/batch",
	body: Outgoing | Outgoing[],
	idempotencyKey?: string,
): Promise<ResendOutcome> {
	const key = process.env.RESEND_API_KEY;
	if (!key) {
		return {
			ok: false,
			kind: "refused",
			message: "RESEND_API_KEY is not set, so sending is off.",
		};
	}

	let response: Response;
	try {
		response = await fetch(`https://api.resend.com${path}`, {
			method: "POST",
			headers: {
				authorization: `Bearer ${key}`,
				"content-type": "application/json",
				"user-agent": "chelsea-commons",
				...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(30_000),
		});
	} catch {
		return {
			ok: false,
			kind: "unreachable",
			message: "Resend did not answer.",
		};
	}

	const payload = (await response.json().catch(() => null)) as {
		id?: string;
		data?: Array<{ id: string }>;
		name?: string;
		message?: string;
	} | null;

	if (response.ok) {
		const ids = Array.isArray(payload?.data)
			? payload.data.map((row) => row.id)
			: payload?.id
				? [payload.id]
				: [];
		return { ok: true, ids };
	}

	const name = payload?.name ?? "";
	const message = payload?.message ?? `Resend answered ${response.status}.`;
	const { status } = response;

	if (status === 429) {
		return {
			ok: false,
			kind: "limited",
			message:
				QUOTA[name] ??
				"Resend is limiting how fast this can send. The rest stay queued; resume in a minute.",
		};
	}
	if (status === 409) {
		return {
			ok: false,
			kind: name === "invalid_idempotent_request" ? "reused" : "busy",
			message,
		};
	}
	if (status >= 400 && status < 500) {
		return status !== 401 && status !== 403 && /`to`/.test(message)
			? { ok: false, kind: "invalid", message }
			: {
					ok: false,
					kind: "refused",
					message: `Resend refused it: ${message}`,
				};
	}
	return { ok: false, kind: "unreachable", message };
}
