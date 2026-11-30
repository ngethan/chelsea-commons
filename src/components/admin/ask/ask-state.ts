import type { ApplyResult } from "@/lib/ai-operations";
import type {
	Card,
	ChatEvent,
	SavedConversation,
	Step,
	ToolResultBlock,
	TranscriptMessage,
} from "@/lib/ai-protocol";
import type Anthropic from "@anthropic-ai/sdk";

export type ContentBlock = Anthropic.Beta.BetaContentBlockParam;

export type AskState = {
	transcript: TranscriptMessage[];
	steps: Record<string, Step>;
	cards: Record<string, Card>;
	draft: ContentBlock[] | null;
	streaming: boolean;
	error: string | null;
};

export const EMPTY: AskState = {
	transcript: [],
	steps: {},
	cards: {},
	draft: null,
	streaming: false,
	error: null,
};

export type AskAction =
	| { type: "hydrate"; saved: SavedConversation }
	| { type: "reset" }
	| { type: "send"; text: string }
	| { type: "event"; event: ChatEvent }
	| { type: "finish" }
	| { type: "apply"; id: string }
	| { type: "applied"; id: string; result: ApplyResult }
	| { type: "applyFailed"; id: string }
	| { type: "discard"; id: string }
	| { type: "error"; message: string | null };

export const DECLINED =
	"The person declined this proposal. Do not retry it unless asked.";
export const MOVED_ON =
	"The person moved on without applying this. Treat it as declined.";
const STOPPED = "Stopped by the person before this finished.";

export function isBusy(state: AskState) {
	return (
		state.streaming ||
		Object.values(state.cards).some((card) => card.status === "applying")
	);
}

export function toSaved(state: AskState): SavedConversation {
	return {
		version: 1,
		transcript: state.transcript,
		steps: state.steps,
		cards: state.cards,
	};
}

function appendUser(
	transcript: TranscriptMessage[],
	content: ContentBlock[],
): TranscriptMessage[] {
	const last = transcript[transcript.length - 1];
	if (last?.role === "user" && Array.isArray(last.content)) {
		return [
			...transcript.slice(0, -1),
			{ role: "user", content: [...last.content, ...content] },
		];
	}
	return [...transcript, { role: "user", content }];
}

function unanswered(transcript: TranscriptMessage[]): ToolResultBlock[] {
	const last = transcript[transcript.length - 1];
	if (last?.role !== "assistant" || !Array.isArray(last.content)) return [];
	return last.content.flatMap((block) =>
		block.type === "tool_use"
			? [
					{
						type: "tool_result" as const,
						tool_use_id: block.id,
						content: STOPPED,
					},
				]
			: [],
	);
}

function answer(
	transcript: TranscriptMessage[],
	id: string,
	pendingResults: ToolResultBlock[],
	content: string,
) {
	return appendUser(transcript, [
		...pendingResults,
		{ type: "tool_result", tool_use_id: id, content },
	]);
}

function appendDelta(
	draft: ContentBlock[],
	kind: "text" | "thinking",
	text: string,
): ContentBlock[] {
	const last = draft[draft.length - 1];
	if (last?.type === "text" && kind === "text")
		return [...draft.slice(0, -1), { ...last, text: last.text + text }];
	if (last?.type === "thinking" && kind === "thinking")
		return [...draft.slice(0, -1), { ...last, thinking: last.thinking + text }];
	return [
		...draft,
		kind === "text"
			? { type: "text", text }
			: { type: "thinking", thinking: text, signature: "" },
	];
}

function onEvent(state: AskState, event: ChatEvent): AskState {
	const draft = state.draft ?? [];
	switch (event.type) {
		case "text":
		case "thinking":
			return { ...state, draft: appendDelta(draft, event.type, event.text) };
		case "tool_start":
			return {
				...state,
				draft: [...draft, { type: "tool_use", ...event.tool }],
				steps: {
					...state.steps,
					[event.tool.id]: { label: event.label, result: null },
				},
			};
		case "tool_result": {
			const { id, type: _type, ...result } = event;
			return {
				...state,
				steps: {
					...state.steps,
					[id]: { label: state.steps[id]?.label ?? "", result },
				},
			};
		}
		case "message":
			return {
				...state,
				transcript: [...state.transcript, event.message],
				draft: event.message.role === "assistant" ? [] : state.draft,
			};
		case "done":
			if (event.reason !== "proposal") return state;
			return {
				...state,
				cards: {
					...state.cards,
					[event.proposal.id]: {
						status: "waiting",
						proposal: event.proposal,
						pendingResults: event.pendingResults,
					},
				},
			};
		case "error":
			return { ...state, error: event.message };
	}
}

const streamingFrom = (state: AskState, next: Partial<AskState>): AskState => ({
	...state,
	...next,
	draft: [],
	streaming: true,
	error: null,
});

export function reduce(state: AskState, action: AskAction): AskState {
	const card = "id" in action ? state.cards[action.id] : undefined;

	switch (action.type) {
		case "hydrate": {
			const cards = Object.fromEntries(
				Object.entries(action.saved.cards).map(([id, c]) => [
					id,
					c.status === "applying"
						? { status: "skipped" as const, proposal: c.proposal }
						: c,
				]),
			);
			return { ...EMPTY, ...action.saved, cards };
		}

		case "reset":
			return EMPTY;

		case "send": {
			const text = action.text.trim();
			if (!text || isBusy(state)) return state;
			let { transcript, cards } = state;
			const waiting = Object.values(cards).find(
				(c): c is Extract<Card, { status: "waiting" }> =>
					c.status === "waiting",
			);
			if (waiting) {
				const { id } = waiting.proposal;
				cards = {
					...cards,
					[id]: { status: "skipped", proposal: waiting.proposal },
				};
				transcript = answer(transcript, id, waiting.pendingResults, MOVED_ON);
			}
			transcript = appendUser(transcript, [
				...unanswered(transcript),
				{ type: "text", text },
			]);
			return streamingFrom(state, { transcript, cards });
		}

		case "event":
			return onEvent(state, action.event);

		case "finish":
			return { ...state, draft: null, streaming: false };

		case "apply":
			if (card?.status !== "waiting" || isBusy(state)) return state;
			return {
				...state,
				cards: { ...state.cards, [action.id]: { ...card, status: "applying" } },
			};

		case "applied": {
			if (card?.status !== "applying") return state;
			const { result } = action;
			return streamingFrom(state, {
				cards: {
					...state.cards,
					[action.id]: { status: "applied", proposal: card.proposal, result },
				},
				transcript: answer(
					state.transcript,
					action.id,
					card.pendingResults,
					JSON.stringify({ decision: "applied", ...result }),
				),
			});
		}

		case "applyFailed":
			if (card?.status !== "applying") return state;
			return {
				...state,
				cards: { ...state.cards, [action.id]: { ...card, status: "waiting" } },
			};

		case "discard":
			if (card?.status !== "waiting" || isBusy(state)) return state;
			return {
				...state,
				cards: {
					...state.cards,
					[action.id]: { status: "discarded", proposal: card.proposal },
				},
				transcript: answer(
					state.transcript,
					action.id,
					card.pendingResults,
					DECLINED,
				),
			};

		case "error":
			return { ...state, error: action.message };
	}
}
