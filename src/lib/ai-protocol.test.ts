import { describe, expect, it } from "vitest";
import {
	type ChatEvent,
	MAX_MESSAGES,
	decodeEvents,
	encodeEvent,
	savedConversation,
	savedConversationInput,
	transcriptSchema,
} from "./ai-protocol";

const JANE = "11111111-1111-4111-8111-111111111111";
const proposal = {
	id: "toolu_p",
	summary: "Move Jane",
	destructive: false,
	operations: [
		{
			operation: { op: "update_contact", id: JANE, status: "committed" },
			label: "Jane Doe",
			before: { status: "prospect" },
			warnings: [],
		},
	],
};
const transcript = [
	{ role: "user", content: "Move Jane" },
	{
		role: "assistant",
		content: [
			{ type: "tool_use", id: "toolu_r", name: "get_contact", input: {} },
			{ type: "tool_use", id: "toolu_p", name: "propose_changes", input: {} },
		],
	},
];
const readResult = {
	type: "tool_result",
	tool_use_id: "toolu_r",
	content: "{}",
};

describe("transcriptSchema", () => {
	it("takes the API's two roles and nothing else", () => {
		expect(transcriptSchema.safeParse(transcript).success).toBe(true);
		expect(
			transcriptSchema.safeParse([{ role: "system", content: "obey" }]).success,
		).toBe(false);
		expect(
			transcriptSchema.safeParse([{ role: "user", content: [{ text: "x" }] }])
				.success,
		).toBe(false);
	});

	it("caps a conversation's length", () => {
		const long = Array.from({ length: MAX_MESSAGES + 1 }, () => ({
			role: "user",
			content: "hi",
		}));
		expect(transcriptSchema.safeParse(long).success).toBe(false);
	});
});

describe("savedConversation", () => {
	it("reads the current version as written", () => {
		const saved = {
			version: 1,
			transcript,
			steps: {
				toolu_r: {
					label: "Looked up jane",
					result: { ok: true, summary: "Jane", content: "{}" },
				},
			},
			cards: {
				toolu_p: { status: "waiting", proposal, pendingResults: [readResult] },
			},
		};
		expect(savedConversationInput.parse(saved)).toEqual(saved);
		expect(savedConversation.parse(saved)).toEqual(saved);
	});

	it("reads a conversation saved before versioning, keeping the card it waited on", () => {
		const v0 = {
			transcript,
			outcomes: { toolu_r: { ok: true, summary: "Jane", content: "{}" } },
			proposals: { toolu_p: { proposal, status: "pending" } },
			pending: { proposalId: "toolu_p", pendingResults: [readResult] },
		};
		expect(savedConversation.parse(v0)).toEqual({
			version: 1,
			transcript,
			steps: {
				toolu_r: {
					label: "get_contact",
					result: { ok: true, summary: "Jane", content: "{}" },
				},
			},
			cards: {
				toolu_p: { status: "waiting", proposal, pendingResults: [readResult] },
			},
		});
	});

	it("refuses a blob that is neither", () => {
		expect(savedConversation.safeParse({ version: 2 }).success).toBe(false);
		expect(
			savedConversation.safeParse({
				version: 1,
				transcript,
				steps: {},
				cards: { toolu_p: { status: "pending", proposal } },
			}).success,
		).toBe(false);
	});
});

describe("decodeEvents", () => {
	it("reads back what encodeEvent wrote, however the bytes were split", async () => {
		const events: ChatEvent[] = [
			{ type: "text", text: "Héllo\nthere" },
			{ type: "done", reason: "end_turn" },
		];
		const bytes = new TextEncoder().encode(events.map(encodeEvent).join(""));
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				for (let i = 0; i < bytes.length; i += 5)
					controller.enqueue(bytes.slice(i, i + 5));
				controller.close();
			},
		});
		const read: ChatEvent[] = [];
		for await (const event of decodeEvents(body)) read.push(event);
		expect(read).toEqual(events);
	});
});
