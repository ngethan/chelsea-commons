import { Route } from "@/routes/api.cron.sync-events";
import { afterEach, describe, expect, it, vi } from "vitest";

const get = (headers: Record<string, string> = {}) => {
	const handlers = Route.options.server?.handlers as {
		GET: (ctx: { request: Request }) => Promise<Response>;
	};
	return handlers.GET({
		request: new Request("http://x/api/cron/sync-events", { headers }),
	});
};

describe("GET /api/cron/sync-events", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.restoreAllMocks();
	});

	it("refuses everybody when CRON_SECRET is unset", async () => {
		vi.stubEnv("CRON_SECRET", "");
		vi.stubEnv("VERCEL_DEPLOY_HOOK_URL", "http://hook.invalid");
		const fetch = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response());
		expect((await get()).status).toBe(401);
		expect((await get({ authorization: "Bearer undefined" })).status).toBe(401);
		expect(fetch).not.toHaveBeenCalled();
	});

	it("refuses a wrong bearer when the secret is set", async () => {
		vi.stubEnv("CRON_SECRET", "s3cret");
		expect((await get({ authorization: "Bearer nope" })).status).toBe(401);
	});
});
