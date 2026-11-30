import type { PostDoc } from "@/lib/post-doc";
import { createContext, useContext, useEffect, useRef, useState } from "react";

export const AUTOSAVE_MS = 2000;

export type Pending = { id: string; doc: PostDoc };

export function createAutosave(
	save: (pending: Pending) => Promise<unknown>,
	onSaved: (saved: boolean) => void,
	delay = AUTOSAVE_MS,
) {
	let pending: Pending | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let queue: Promise<void> = Promise.resolve();
	let saved = true;

	const mark = (value: boolean) => {
		if (value === saved) return;
		saved = value;
		onSaved(value);
	};

	function flush(): Promise<void> {
		if (timer) clearTimeout(timer);
		timer = null;

		const run = queue.then(async () => {
			const next = pending;
			if (!next) return;
			pending = null;
			try {
				await save(next);
			} catch (err) {
				pending ??= next;
				throw err;
			}
			if (!pending) mark(true);
		});
		queue = run.catch(() => {});
		return run;
	}

	function change(next: Pending) {
		pending = next;
		mark(false);
		if (timer) clearTimeout(timer);
		timer = setTimeout(() => flush().catch(() => {}), delay);
	}

	return { change, flush, isSaved: () => saved };
}

export type Autosave = ReturnType<typeof createAutosave> & { saved: boolean };

export const AutosaveContext = createContext<Autosave | null>(null);

export function useAutosaveContext(): Autosave {
	const autosave = useContext(AutosaveContext);
	if (!autosave) throw new Error("The editor is outside a post's layout.");
	return autosave;
}

export function useAutosave(
	save: (pending: Pending) => Promise<unknown>,
): Autosave {
	const [saved, setSaved] = useState(true);
	const send = useRef(save);
	send.current = save;
	const [autosave] = useState(() =>
		createAutosave((pending) => send.current(pending), setSaved),
	);

	useEffect(() => {
		const warn = (event: BeforeUnloadEvent) => {
			if (!autosave.isSaved()) event.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => {
			window.removeEventListener("beforeunload", warn);
			autosave.flush().catch(() => {});
		};
	}, [autosave]);

	return { ...autosave, saved };
}
