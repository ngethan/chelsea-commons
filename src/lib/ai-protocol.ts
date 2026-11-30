import {
	type Proposal,
	applyResultSchema,
	proposalSchema,
} from "@/lib/ai-operations";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export type TranscriptMessage = Anthropic.Beta.BetaMessageParam;
export type ToolResultBlock = Anthropic.Beta.BetaToolResultBlockParam;

export const MAX_MESSAGES = 400;
export const MAX_CONVERSATION_BYTES = 4_000_000;

const block = z.looseObject({ type: z.string() });

const transcriptMessage = z.custom<TranscriptMessage>(
	(value) =>
		z
			.object({
				role: z.enum(["user", "assistant"]),
				content: z.union([z.string(), z.array(block)]),
			})
			.safeParse(value).success,
	{ message: "not a transcript message" },
);

export const transcriptSchema = z.array(transcriptMessage).max(MAX_MESSAGES);

const toolResultBlock = z.custom<ToolResultBlock>(
	(value) =>
		z
			.object({ type: z.literal("tool_result"), tool_use_id: z.string() })
			.safeParse(value).success,
	{ message: "not a tool result" },
);

export type ChatEvent =
	| { type: "thinking"; text: string }
	| { type: "text"; text: string }
	| {
			type: "tool_start";
			tool: { id: string; name: string; input: Record<string, unknown> };
			label: string;
	  }
	| {
			type: "tool_result";
			id: string;
			ok: boolean;
			summary: string;
			content: string;
	  }
	| { type: "message"; message: TranscriptMessage }
	| {
			type: "done";
			reason: "end_turn" | "max_rounds" | "refusal" | "aborted";
	  }
	| {
			type: "done";
			reason: "proposal";
			proposal: Proposal;
			pendingResults: ToolResultBlock[];
	  }
	| { type: "error"; message: string };

export function encodeEvent(event: ChatEvent) {
	return `${JSON.stringify(event)}\n`;
}

export async function* decodeEvents(
	body: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatEvent> {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	for (;;) {
		const { value, done } = await reader.read();
		buffer += decoder.decode(value, { stream: !done });
		const lines = buffer.split("\n");
		buffer = done ? "" : (lines.pop() ?? "");
		for (const line of lines) if (line.trim()) yield JSON.parse(line);
		if (done) return;
	}
}

const toolOutcome = z.object({
	ok: z.boolean(),
	summary: z.string(),
	content: z.string(),
});

const stepSchema = z.object({
	label: z.string(),
	result: toolOutcome.nullable(),
});
export type Step = z.output<typeof stepSchema>;

export const cardSchema = z.discriminatedUnion("status", [
	z.object({
		status: z.literal("waiting"),
		proposal: proposalSchema,
		pendingResults: z.array(toolResultBlock),
	}),
	z.object({
		status: z.literal("applying"),
		proposal: proposalSchema,
		pendingResults: z.array(toolResultBlock),
	}),
	z.object({
		status: z.literal("applied"),
		proposal: proposalSchema,
		result: applyResultSchema,
	}),
	z.object({ status: z.literal("discarded"), proposal: proposalSchema }),
	z.object({ status: z.literal("skipped"), proposal: proposalSchema }),
]);
export type Card = z.output<typeof cardSchema>;

const savedV1 = z.object({
	version: z.literal(1),
	transcript: transcriptSchema,
	steps: z.record(z.string(), stepSchema),
	cards: z.record(z.string(), cardSchema),
});
export type SavedConversation = z.output<typeof savedV1>;

export const savedConversationInput = savedV1;

const savedV0 = z
	.object({
		transcript: transcriptSchema,
		outcomes: z.record(z.string(), toolOutcome),
		proposals: z.record(
			z.string(),
			z.object({
				proposal: proposalSchema,
				status: z.enum([
					"pending",
					"applying",
					"applied",
					"discarded",
					"skipped",
				]),
				result: applyResultSchema.optional(),
			}),
		),
		pending: z
			.object({
				proposalId: z.string(),
				pendingResults: z.array(toolResultBlock),
			})
			.nullable(),
	})
	.transform((v0): SavedConversation => {
		const names = new Map<string, string>();
		for (const message of v0.transcript)
			if (Array.isArray(message.content))
				for (const b of message.content)
					if (b.type === "tool_use") names.set(b.id, b.name);
		const cards: Record<string, Card> = {};
		for (const [id, { proposal, status, result }] of Object.entries(
			v0.proposals,
		)) {
			cards[id] =
				status === "applied" && result
					? { status, proposal, result }
					: v0.pending?.proposalId === id
						? {
								status: "waiting",
								proposal,
								pendingResults: v0.pending.pendingResults,
							}
						: { status: status === "discarded" ? status : "skipped", proposal };
		}
		return {
			version: 1,
			transcript: v0.transcript,
			steps: Object.fromEntries(
				Object.entries(v0.outcomes).map(([id, result]) => [
					id,
					{ label: names.get(id) ?? "Looked something up", result },
				]),
			),
			cards,
		};
	});

export const savedConversation = z.union([savedV1, savedV0]);
