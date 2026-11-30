import type { Proposal } from "@/lib/ai-operations";
import type { ChatEvent } from "@/lib/ai-protocol";
import { describe, expect, it } from "vitest";
import {
	type AskAction,
	type AskState,
	DECLINED,
	EMPTY,
	MOVED_ON,
	isBusy,
	reduce,
	toSaved,
} from "./ask-state";

const JANE = "11111111-1111-4111-8111-111111111111";

const proposal: Proposal = {
	id: "toolu_propose",
	summary: "Move Jane to committed",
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

const readResult = {
	type: "tool_result" as const,
	tool_use_id: "toolu_read",
	content: '{"total":1}',
};

const run = (state: AskState, ...actions: AskAction[]) =>
	actions.reduce(reduce, state);
const event = (e: ChatEvent): AskAction => ({ type: "event", event: e });

function waiting() {
	return run(
		EMPTY,
		{ type: "send", text: "Move Jane to committed" },
		event({
			type: "tool_start",
			tool: { id: "toolu_read", name: "get_contact", input: {} },
			label: "Looked up jane@acme.com",
		}),
		event({
			type: "message",
			message: {
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: "toolu_read",
						name: "get_contact",
						input: {},
					},
					{
						type: "tool_use",
						id: "toolu_propose",
						name: "propose_changes",
						input: {},
					},
				],
			},
		}),
		event({
			type: "tool_result",
			id: "toolu_read",
			ok: true,
			summary: "Jane Doe",
			content: '{"total":1}',
		}),
		event({
			type: "done",
			reason: "proposal",
			proposal,
			pendingResults: [readResult],
		}),
		{ type: "finish" },
	);
}

describe("the proposal card's lifecycle", () => {
	it("waits on the person once the turn ends with a proposal", () => {
		const state = waiting();
		expect(state.cards.toolu_propose).toEqual({
			status: "waiting",
			proposal,
			pendingResults: [readResult],
		});
		expect(state.steps.toolu_read).toEqual({
			label: "Looked up jane@acme.com",
			result: { ok: true, summary: "Jane Doe", content: '{"total":1}' },
		});
		expect(isBusy(state)).toBe(false);
	});

	it("will not send while a card is applying, so the model is never told it was declined", () => {
		const applying = run(waiting(), { type: "apply", id: "toolu_propose" });
		expect(applying.cards.toolu_propose.status).toBe("applying");
		expect(isBusy(applying)).toBe(true);
		expect(reduce(applying, { type: "send", text: "never mind" })).toBe(
			applying,
		);
		expect(reduce(applying, { type: "discard", id: "toolu_propose" })).toBe(
			applying,
		);
	});

	it("answers the model with what applied, beside the reads of the same round", () => {
		const result = {
			results: [{ index: 0, ok: true, message: "Updated Jane Doe", id: JANE }],
			applied: 1,
			failed: 0,
		};
		const state = run(
			waiting(),
			{ type: "apply", id: "toolu_propose" },
			{ type: "applied", id: "toolu_propose", result },
		);
		expect(state.cards.toolu_propose).toEqual({
			status: "applied",
			proposal,
			result,
		});
		expect(state.streaming).toBe(true);
		expect(state.transcript.at(-1)).toEqual({
			role: "user",
			content: [
				readResult,
				{
					type: "tool_result",
					tool_use_id: "toolu_propose",
					content: JSON.stringify({ decision: "applied", ...result }),
				},
			],
		});
	});

	it("goes back to waiting when Apply fails, so it can be pressed again", () => {
		const state = run(
			waiting(),
			{ type: "apply", id: "toolu_propose" },
			{ type: "applyFailed", id: "toolu_propose" },
		);
		expect(state.cards.toolu_propose.status).toBe("waiting");
	});

	it("applies once, however often Apply is pressed", () => {
		const once = run(waiting(), { type: "apply", id: "toolu_propose" });
		expect(reduce(once, { type: "apply", id: "toolu_propose" })).toBe(once);
	});

	it("tells the model a discarded card was declined, and does not start a turn", () => {
		const state = run(waiting(), { type: "discard", id: "toolu_propose" });
		expect(state.cards.toolu_propose.status).toBe("discarded");
		expect(state.streaming).toBe(false);
		expect(state.transcript.at(-1)).toEqual({
			role: "user",
			content: [
				readResult,
				{
					type: "tool_result",
					tool_use_id: "toolu_propose",
					content: DECLINED,
				},
			],
		});
	});

	it("treats a message typed past a waiting card as declining it", () => {
		const state = run(waiting(), { type: "send", text: "Actually, not yet" });
		expect(state.cards.toolu_propose.status).toBe("skipped");
		expect(state.streaming).toBe(true);
		expect(state.transcript.at(-1)).toEqual({
			role: "user",
			content: [
				readResult,
				{
					type: "tool_result",
					tool_use_id: "toolu_propose",
					content: MOVED_ON,
				},
				{ type: "text", text: "Actually, not yet" },
			],
		});
	});

	it("closes a card that was applying when the page went away", () => {
		const saved = toSaved(
			run(waiting(), { type: "apply", id: "toolu_propose" }),
		);
		const state = reduce(EMPTY, { type: "hydrate", saved });
		expect(state.cards.toolu_propose).toEqual({ status: "skipped", proposal });
		expect(isBusy(state)).toBe(false);
	});
});

describe("turns", () => {
	it("refuses a blank message and a message while streaming", () => {
		expect(reduce(EMPTY, { type: "send", text: "  " })).toBe(EMPTY);
		const streaming = reduce(EMPTY, { type: "send", text: "Hello" });
		expect(reduce(streaming, { type: "send", text: "Again" })).toBe(streaming);
	});

	it("answers tool calls a stopped turn left open before the next message", () => {
		const state = run(
			EMPTY,
			{ type: "send", text: "Who is at Acme?" },
			event({
				type: "message",
				message: {
					role: "assistant",
					content: [
						{
							type: "tool_use",
							id: "toolu_a",
							name: "list_contacts",
							input: {},
						},
					],
				},
			}),
			{ type: "finish" },
			{ type: "send", text: "Go on" },
		);
		expect(state.transcript.at(-1)).toEqual({
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: "toolu_a",
					content: "Stopped by the person before this finished.",
				},
				{ type: "text", text: "Go on" },
			],
		});
	});

	it("streams text into the draft and drops it for the finished message", () => {
		const drafting = run(
			EMPTY,
			{ type: "send", text: "Hi" },
			event({ type: "text", text: "Hel" }),
			event({ type: "text", text: "lo" }),
		);
		expect(drafting.draft).toEqual([{ type: "text", text: "Hello" }]);
		const done = run(
			drafting,
			event({
				type: "message",
				message: {
					role: "assistant",
					content: [{ type: "text", text: "Hello" }],
				},
			}),
			event({ type: "done", reason: "end_turn" }),
			{ type: "finish" },
		);
		expect(done.draft).toBeNull();
		expect(done.streaming).toBe(false);
		expect(done.transcript).toHaveLength(2);
	});
});
