import {
	type AskAction,
	type AskState,
	EMPTY,
	isBusy,
	reduce,
	toSaved,
} from "@/components/admin/ask/ask-state";
import {
	type SavedConversation,
	type TranscriptMessage,
	decodeEvents,
} from "@/lib/ai-protocol";
import { toast } from "@/lib/toast";
import { trpc } from "@/trpc/client";
import { useCallback, useEffect, useRef, useState } from "react";

const CURRENT_KEY = "ask-ai:conversation";

function titleFor(transcript: TranscriptMessage[]) {
	for (const message of transcript) {
		if (message.role !== "user") continue;
		const text =
			typeof message.content === "string"
				? message.content
				: message.content
						.flatMap((b) => (b.type === "text" ? [b.text] : []))
						.join(" ");
		const line = text.trim().split("\n")[0]?.trim();
		if (line) return line.length > 80 ? `${line.slice(0, 79)}…` : line;
	}
	return "Conversation";
}

function readCurrent() {
	try {
		return localStorage.getItem(CURRENT_KEY);
	} catch {
		return null;
	}
}

function writeCurrent(id: string | null) {
	try {
		if (id) localStorage.setItem(CURRENT_KEY, id);
		else localStorage.removeItem(CURRENT_KEY);
	} catch {}
}

export function useAsk() {
	const [state, setState] = useState<AskState>(EMPTY);
	const stateRef = useRef(state);
	const dispatch = useCallback((action: AskAction) => {
		stateRef.current = reduce(stateRef.current, action);
		setState(stateRef.current);
		return stateRef.current;
	}, []);

	const abortRef = useRef<AbortController | null>(null);
	const hydratedRef = useRef(false);
	const savedRef = useRef("");
	const idRef = useRef<string | null>(null);
	const [conversationId, setConversationId] = useState<string | null>(null);
	const utils = trpc.useUtils();
	const apply = trpc.ai.applyProposal.useMutation({
		meta: { toast: false },
	});

	const adopt = useCallback((id: string | null) => {
		idRef.current = id;
		setConversationId(id);
		writeCurrent(id);
	}, []);

	const open = useCallback(
		(id: string, saved: SavedConversation) => {
			savedRef.current = JSON.stringify(saved);
			dispatch({ type: "hydrate", saved });
			adopt(id);
		},
		[dispatch, adopt],
	);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			const id = readCurrent();
			if (id) {
				try {
					const row = await utils.client.ai.conversation.query({ id });
					if (!cancelled) open(id, row.state);
				} catch {
					writeCurrent(null);
				}
			}
			hydratedRef.current = true;
		})();
		return () => {
			cancelled = true;
		};
	}, [utils, open]);

	useEffect(() => {
		if (!hydratedRef.current || isBusy(state)) return;
		if (state.transcript.length === 0) return;
		const snapshot = toSaved(state);
		const encoded = JSON.stringify(snapshot);
		if (encoded === savedRef.current) return;

		const handle = setTimeout(async () => {
			try {
				const row = await utils.client.ai.saveConversation.mutate({
					id: idRef.current ?? undefined,
					title: titleFor(snapshot.transcript),
					state: snapshot,
				});
				savedRef.current = encoded;
				if (row.id !== idRef.current) adopt(row.id);
				void utils.ai.conversations.invalidate();
			} catch (err) {
				console.error("[ask] save failed", err);
			}
		}, 600);
		return () => clearTimeout(handle);
	}, [state, utils, adopt]);

	useEffect(() => () => abortRef.current?.abort(), []);

	const run = useCallback(
		async (transcript: TranscriptMessage[]) => {
			abortRef.current?.abort();
			const controller = new AbortController();
			abortRef.current = controller;

			try {
				const response = await fetch("/api/ai/chat", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ messages: transcript }),
					signal: controller.signal,
				});

				if (!response.ok || !response.body) {
					const body = await response.json().catch(() => null);
					dispatch({
						type: "error",
						message:
							(body as { error?: string } | null)?.error ??
							(response.status === 401
								? "Sign in again, your session expired."
								: "The assistant did not answer."),
					});
					return;
				}

				for await (const event of decodeEvents(response.body))
					dispatch({ type: "event", event });
			} catch (err) {
				if (!controller.signal.aborted) {
					dispatch({ type: "error", message: "Lost the connection." });
					console.error("[ask]", err);
				}
			} finally {
				if (abortRef.current === controller) abortRef.current = null;
				dispatch({ type: "finish" });
			}
		},
		[dispatch],
	);

	const send = useCallback(
		(text: string) => {
			const before = stateRef.current;
			const after = dispatch({ type: "send", text });
			if (after !== before) void run(after.transcript);
		},
		[dispatch, run],
	);

	const decide = useCallback(
		async (id: string, decision: "apply" | "discard") => {
			if (decision === "discard") {
				dispatch({ type: "discard", id });
				return;
			}

			const before = stateRef.current;
			const applying = dispatch({ type: "apply", id }).cards[id];
			if (stateRef.current === before || applying?.status !== "applying")
				return;

			try {
				const result = await apply.mutateAsync({
					operations: applying.proposal.operations.map((o) => o.operation),
				});
				const next = dispatch({ type: "applied", id, result });
				void utils.invalidate();
				if (result.failed === 0) {
					toast.success(
						result.applied === 1 ? "Applied." : `${result.applied} applied.`,
					);
				} else {
					toast.warning(`${result.applied} applied, ${result.failed} failed.`);
				}
				void run(next.transcript);
			} catch (err) {
				dispatch({ type: "applyFailed", id });
				toast.error(err instanceof Error ? err.message : "Could not apply.");
			}
		},
		[apply, dispatch, run, utils],
	);

	const stop = useCallback(() => {
		abortRef.current?.abort();
	}, []);

	const reset = useCallback(() => {
		abortRef.current?.abort();
		dispatch({ type: "reset" });
		savedRef.current = "";
		adopt(null);
	}, [dispatch, adopt]);

	const load = useCallback(
		async (id: string) => {
			if (id === idRef.current) return;
			abortRef.current?.abort();
			try {
				const row = await utils.client.ai.conversation.query({ id });
				open(id, row.state);
			} catch (err) {
				toast.error(err instanceof Error ? err.message : "Could not open it.");
			}
		},
		[utils, open],
	);

	const remove = useCallback(
		async (id: string) => {
			try {
				await utils.client.ai.removeConversation.mutate({ id });
			} catch (err) {
				toast.error(
					err instanceof Error ? err.message : "Could not delete it.",
				);
				return;
			}
			void utils.ai.conversations.invalidate();
			if (id === idRef.current) reset();
		},
		[utils, reset],
	);

	return {
		state,
		busy: isBusy(state),
		conversationId,
		send,
		decide,
		stop,
		reset,
		load,
		remove,
	};
}
