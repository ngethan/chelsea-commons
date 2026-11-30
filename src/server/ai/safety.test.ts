import type { ChatEvent } from "@/lib/ai-protocol";
import type { SignedIn } from "@/server/ai/caller";
import { createCallerFactory } from "@/server/trpc/init";
import { appRouter } from "@/server/trpc/root";
import { describe, expect, it, vi } from "vitest";

const ROUND = [
	{ type: "tool_use", id: "toolu_read", name: "list_tags", input: {} },
	{
		type: "tool_use",
		id: "toolu_propose",
		name: "propose_changes",
		input: {
			summary: "Add Initech",
			operations: [{ op: "create_organization", name: "Initech" }],
		},
	},
];

const requests: Array<{ tools: Array<{ name: string }> }> = [];

vi.mock("@anthropic-ai/sdk", () => ({
	default: class {
		beta = {
			messages: {
				stream(params: { tools: Array<{ name: string }> }) {
					requests.push(params);
					return {
						async *[Symbol.asyncIterator]() {
							for (const [index, block] of ROUND.entries()) {
								yield {
									type: "content_block_start",
									index,
									content_block: { ...block, input: {} },
								};
								yield {
									type: "content_block_delta",
									index,
									delta: {
										type: "input_json_delta",
										partial_json: JSON.stringify(block.input),
									},
								};
								yield { type: "content_block_stop", index };
							}
						},
						finalMessage: async () => ({
							content: ROUND,
							stop_reason: "tool_use",
						}),
					};
				},
			},
		};
	},
}));

const user = {
	id: "user-safety",
	email: "safety@example.test",
	name: "Safety",
	emailVerified: true,
	createdAt: new Date(),
	updatedAt: new Date(),
};

const untouchable = new Proxy(
	{},
	{
		get(_, key) {
			throw new Error(`the database was touched: db.${String(key)}`);
		},
	},
) as SignedIn["db"];

describe("the model's tools", () => {
	it("are the reads and propose_changes, nothing else", async () => {
		const { TOOLS } = await import("./chat");
		const { READ_TOOLS } = await import("./read-tools");
		expect(TOOLS.map((t) => t.name).sort()).toEqual(
			[...READ_TOOLS.map((t) => t.name), "propose_changes"].sort(),
		);
	});

	it("turn a proposal into a card, and call nothing but reads to do it", async () => {
		const { runChat } = await import("./chat");
		const calls: string[] = [];
		const answers: Record<string, unknown> = {
			"tags.list": [{ id: "t1", name: "advisor", count: 3 }],
			"organizations.all": [],
		};
		const path = (parts: string[]): unknown =>
			new Proxy(() => {}, {
				get: (_, key) => path([...parts, String(key)]),
				apply: async () => {
					const name = parts.join(".");
					calls.push(name);
					if (!(name in answers)) throw new Error(`unexpected ${name}`);
					return answers[name];
				},
			});
		const tc = {
			ctx: { headers: new Headers(), db: untouchable, user, role: "member" },
			caller: path([]),
		} as Parameters<typeof runChat>[0]["tc"];

		const events: ChatEvent[] = [];
		for await (const event of runChat({
			messages: [{ role: "user", content: "Add Initech" }],
			tc,
			signal: new AbortController().signal,
		}))
			events.push(event);

		expect(calls.sort()).toEqual(["organizations.all", "tags.list"]);
		expect(requests).toHaveLength(1);
		const done = events.at(-1);
		expect(done).toMatchObject({
			type: "done",
			reason: "proposal",
			proposal: {
				id: "toolu_propose",
				operations: [{ operation: { op: "create_organization" } }],
			},
			pendingResults: [{ type: "tool_result", tool_use_id: "toolu_read" }],
		});
		expect(
			events
				.filter((e) => e.type === "tool_start")
				.map((e) => e.type === "tool_start" && e.label),
		).toEqual(["Listed tags", "Drafted changes"]);
	});
});

describe("applying", () => {
	it("is refused to a viewer before anything is read or written", async () => {
		const caller = createCallerFactory(appRouter)({
			headers: new Headers(),
			db: untouchable,
			user,
			role: "viewer",
		});
		await expect(
			caller.ai.applyProposal({
				operations: [{ op: "create_organization", name: "Initech" }],
			}),
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Viewers cannot make changes.",
		});
	});
});

describe("the assistant's caller", () => {
	it("has no way to campaigns", async () => {
		const { makeCaller } = await import("./caller");
		const caller = await makeCaller({
			headers: new Headers(),
			db: untouchable,
			user,
			role: "owner",
		});
		// @ts-expect-error: campaigns is not on the assistant's caller.
		const send = caller.campaigns.send;
		await expect(send({ id: "x" })).rejects.toMatchObject({
			code: "NOT_FOUND",
			message: expect.stringMatching(/no procedure found/i),
		});
	});
});
