import { afterEach, describe, expect, it, vi } from "vitest";
import { resendPost } from "./resend";

const message = {
	from: "a@b.co",
	to: ["c@d.co"],
	subject: "s",
	text: "t",
	html: "h",
};

function answer(status: number, body: unknown) {
	const fetch = vi.fn(async () => Response.json(body, { status }));
	vi.stubGlobal("fetch", fetch);
	return fetch;
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("resendPost", () => {
	it("refuses without a key and calls nobody", async () => {
		vi.stubEnv("RESEND_API_KEY", "");
		const fetch = answer(200, {});
		expect(await resendPost("/emails", message)).toMatchObject({
			ok: false,
			kind: "refused",
		});
		expect(fetch).not.toHaveBeenCalled();
	});

	it("sends the idempotency key and returns ids in batch order", async () => {
		vi.stubEnv("RESEND_API_KEY", "re_test");
		const fetch = answer(200, { data: [{ id: "one" }, { id: "two" }] });
		const outcome = await resendPost(
			"/emails/batch",
			[message, message],
			"k/1",
		);
		expect(outcome).toEqual({ ok: true, ids: ["one", "two"] });
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe("https://api.resend.com/emails/batch");
		expect((init.headers as Record<string, string>)["idempotency-key"]).toBe(
			"k/1",
		);
	});

	it.each([
		[429, "rate_limit_exceeded", "m", "limited"],
		[429, "daily_quota_exceeded", "m", "limited"],
		[409, "concurrent_idempotent_requests", "m", "busy"],
		[409, "invalid_idempotent_request", "m", "reused"],
		[403, "validation_error", "Invalid `to` field.", "refused"],
		[422, "validation_error", "Invalid `to` field.", "invalid"],
		[422, "validation_error", "Invalid `from` field.", "refused"],
		[422, "missing_required_field", "m", "refused"],
		[400, "validation_error", "m", "refused"],
		[500, "application_error", "m", "unreachable"],
	])("sorts %i %s (%s) as %s", async (status, name, text, kind) => {
		vi.stubEnv("RESEND_API_KEY", "re_test");
		answer(status, { name, message: text });
		expect(await resendPost("/emails/batch", [message], "k")).toMatchObject({
			ok: false,
			kind,
		});
	});

	it("says a used-up quota in plain words", async () => {
		vi.stubEnv("RESEND_API_KEY", "re_test");
		answer(429, { name: "daily_quota_exceeded" });
		const outcome = await resendPost("/emails/batch", [message], "k");
		expect(outcome.ok === false && outcome.message).toBe(
			"Resend's daily sending quota is used up. The rest stay queued; resume after midnight UTC.",
		);
	});

	it("treats no answer as possibly sent", async () => {
		vi.stubEnv("RESEND_API_KEY", "re_test");
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => {
				throw new TypeError("fetch failed");
			}),
		);
		expect(await resendPost("/emails/batch", [message], "k")).toMatchObject({
			ok: false,
			kind: "unreachable",
		});
	});
});
