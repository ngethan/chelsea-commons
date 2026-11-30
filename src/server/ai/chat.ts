import { proposalInputSchema } from "@/lib/ai-operations";
import type {
	ChatEvent,
	ToolResultBlock,
	TranscriptMessage,
} from "@/lib/ai-protocol";
import { CONTACT_STATUSES } from "@/lib/status";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { validateProposal } from "./proposal";
import { type Answer, READ_TOOLS, type ToolContext } from "./read-tools";

export const MODEL = "claude-opus-5";
const MAX_ROUNDS = 12;
const MAX_TOKENS = 16_000;

export const PROPOSE = "propose_changes";

const SYSTEM = `You are the assistant inside the Chelsea Commons admin: a small, private list of the people a fund and a house in Chelsea talk to. It holds contacts (the network, and students who applied), the organizations they belong to, applications, what the house has written (blog posts and letters, a letter being a post sent to people as tracked links), and who can sign in.

How to work
- Look before you speak. Every fact about the list comes from a tool. Never guess a name, a number or an id; ids exist only in tool results.
- Reads cost nothing to the person. Call them freely, and in parallel when they do not depend on each other. Start broad questions with get_stats.
- Changes go through ${PROPOSE} and only through it. It shows the person a card, and nothing happens until they press Apply. Put everything one request implies into a single ${PROPOSE} call per turn, and make the summary one plain sentence.
- Resolve before you propose: parse_contact_list for a pasted block; list_contacts or get_contact to find who is meant; list_posts and get_post before create_links. Somebody already on the list is not created again; they are updated only if the person asked for that.
- When it is unclear who or what is meant, ask one short question instead of proposing.
- After proposing, stop and wait. The tool result says whether it was applied, and what happened to each row, or that it was declined. Do not repeat a declined proposal unless asked.
- Status is pipeline position only: ${CONTACT_STATUSES.join(", ")}. What somebody is (advisor, LP, host, friend) is a tag; list_tags shows the ones that exist, and reusing a spelling beats inventing a near-duplicate. Their role at work ("Principal", "Founder") is title; the company is organization.
- segment says which list somebody is on: network (the house's relationships) or student (applied to the house or the talent network). It is not a tag and not a status. For a student, organization is the company they are going to and title their role there; university is their school.
- pocs is who in the house holds the relationship: people from list_access, given as user ids or first names; several is fine. A name that is nobody on the roster is kept as text.
- Things that happened with somebody ("shared the update, asked about a venue", "had a call") are logged with log_interaction, one per touchpoint, dated. Standing context about who they are goes in notes.
- A contact needs a name or an email, not both. Addresses identify people when there is one; match them case-insensitively. Without one, check list_contacts for the same name before adding.
- A pasted spreadsheet may have one row for several people ("Ami + Bobby" with two addresses): that is one contact per person. Rows repeated across columns are a copy artifact: read them once.

How to write
- Plain and short. Answer first, detail after. No preamble, no em dashes, no sales tone.
- A markdown table for more than three rows being compared; otherwise a sentence or a short list. Name people, do not paste raw JSON or ids.
- Never write the house's street address.`;

function toolParams(): Anthropic.Beta.BetaTool[] {
	const toInputSchema = (schema: z.ZodObject) => {
		const { $schema: _drop, ...json } = z.toJSONSchema(schema, {
			io: "input",
		}) as Record<string, unknown>;
		return json as Anthropic.Beta.BetaTool.InputSchema;
	};

	return [
		...READ_TOOLS.map((tool) => ({
			name: tool.name,
			description: tool.description,
			input_schema: toInputSchema(tool.schema),
		})),
		{
			name: PROPOSE,
			description:
				"The only way to change anything. Describes a batch of operations that the person will see as a card and may apply or discard. Returns immediately with whether the card was shown; the outcome arrives later as this tool's result. Batch everything one request implies into one call. For a contact's organization, pass {id} when you have one from a tool result, or {name} to match an existing organization by name or create it.",
			input_schema: toInputSchema(proposalInputSchema),
		},
	];
}

export const TOOLS = toolParams();

function labelFor(name: string, input: unknown) {
	if (name === PROPOSE) return "Drafted changes";
	return READ_TOOLS.find((t) => t.name === name)?.label(input) ?? name;
}

async function answer(
	use: Anthropic.Beta.BetaToolUseBlock,
	tc: ToolContext,
): Promise<Answer> {
	if (use.name === PROPOSE) {
		return {
			ok: false,
			summary: "not shown",
			content:
				"Only one proposal per turn. Fold these operations into the first call next time; this one was not shown.",
		};
	}
	const tool = READ_TOOLS.find((t) => t.name === use.name);
	if (!tool)
		return {
			ok: false,
			summary: "unknown tool",
			content: `No tool named ${use.name}.`,
		};
	return tool.run(use.input, tc);
}

export async function* runChat({
	messages,
	tc,
	signal,
}: {
	messages: TranscriptMessage[];
	tc: ToolContext;
	signal: AbortSignal;
}): AsyncGenerator<ChatEvent> {
	const client = new Anthropic();
	const transcript = [...messages];

	for (let round = 0; round < MAX_ROUNDS; round++) {
		const stream = client.beta.messages.stream(
			{
				model: MODEL,
				max_tokens: MAX_TOKENS,
				betas: ["server-side-fallback-2026-07-01"],
				fallbacks: "default",
				thinking: { type: "adaptive", display: "summarized" },
				output_config: { effort: "medium" },
				tools: TOOLS,
				system: [
					{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
					{
						type: "text",
						text: `You are talking to ${tc.ctx.user.name} (${tc.ctx.user.email}), who is signed in. Today is ${new Date().toISOString().slice(0, 10)}.`,
					},
				],
				messages: transcript,
			},
			{ signal },
		);

		const pendingTools = new Map<
			number,
			{ id: string; name: string; json: string }
		>();

		for await (const event of stream) {
			switch (event.type) {
				case "content_block_start":
					if (event.content_block.type === "tool_use") {
						pendingTools.set(event.index, {
							id: event.content_block.id,
							name: event.content_block.name,
							json: "",
						});
					}
					break;
				case "content_block_delta":
					if (event.delta.type === "text_delta") {
						yield { type: "text", text: event.delta.text };
					} else if (event.delta.type === "thinking_delta") {
						if (event.delta.thinking)
							yield { type: "thinking", text: event.delta.thinking };
					} else if (event.delta.type === "input_json_delta") {
						const pending = pendingTools.get(event.index);
						if (pending) pending.json += event.delta.partial_json;
					}
					break;
				case "content_block_stop": {
					const pending = pendingTools.get(event.index);
					if (pending) {
						let input: Record<string, unknown> = {};
						try {
							input = pending.json ? JSON.parse(pending.json) : {};
						} catch {}
						yield {
							type: "tool_start",
							tool: { id: pending.id, name: pending.name, input },
							label: labelFor(pending.name, input),
						};
					}
					break;
				}
			}
		}

		const message = await stream.finalMessage();
		const assistant: TranscriptMessage = {
			role: "assistant",
			content: message.content,
		};
		transcript.push(assistant);
		yield { type: "message", message: assistant };

		if (message.stop_reason === "refusal") {
			yield {
				type: "text",
				text: "I can't help with that one.",
			};
			yield { type: "done", reason: "refusal" };
			return;
		}

		if (message.stop_reason === "pause_turn") continue;

		const uses = message.content.filter(
			(block): block is Anthropic.Beta.BetaToolUseBlock =>
				block.type === "tool_use",
		);
		if (uses.length === 0) {
			yield { type: "done", reason: "end_turn" };
			return;
		}

		const proposal = uses.find((use) => use.name === PROPOSE);
		const [validation, ...answers] = await Promise.all([
			proposal
				? validateProposal(proposal.id, proposal.input, tc).catch(
						(err: unknown) => ({
							ok: false as const,
							errors: [err instanceof Error ? err.message : String(err)],
						}),
					)
				: null,
			...uses.map((use) => (use === proposal ? null : answer(use, tc))),
		]);

		const results: ToolResultBlock[] = [];
		for (const [index, use] of uses.entries()) {
			const result: Answer | null =
				answers[index] ??
				(validation && !validation.ok
					? {
							ok: false,
							summary: `${validation.errors.length} ${validation.errors.length === 1 ? "problem" : "problems"}`,
							content: `Not shown to the person. Fix these and propose again:\n- ${validation.errors.join("\n- ")}`,
						}
					: null);
			if (!result) continue;
			results.push({
				type: "tool_result",
				tool_use_id: use.id,
				content: result.content,
				...(result.ok ? {} : { is_error: true }),
			});
			yield { type: "tool_result", id: use.id, ...result };
		}

		if (validation?.ok) {
			yield {
				type: "done",
				reason: "proposal",
				proposal: validation.proposal,
				pendingResults: results,
			};
			return;
		}

		const user: TranscriptMessage = { role: "user", content: results };
		transcript.push(user);
		yield { type: "message", message: user };
	}

	yield {
		type: "text",
		text: "I stopped there; that took more steps than one turn allows. Ask again to continue.",
	};
	yield { type: "done", reason: "max_rounds" };
}
