import { useState } from "react";

export type DraftForm<D> = { seed: D; draft: D };

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

export function rebase<D extends object>(
	form: DraftForm<D> | null,
	record: D,
): DraftForm<D> {
	if (!form) return { seed: record, draft: record };
	const draft = { ...record };
	for (const key of Object.keys(record) as (keyof D)[]) {
		if (!same(form.draft[key], form.seed[key])) draft[key] = form.draft[key];
	}
	return { seed: record, draft };
}

export function useRecordDraft<D extends object>(
	record: D | null | undefined,
	provisional?: D | null,
) {
	const [form, setForm] = useState<DraftForm<D> | null>(() => {
		const first = record ?? provisional;
		return first ? { seed: first, draft: first } : null;
	});
	const key = record ? JSON.stringify(record) : null;
	const [seen, setSeen] = useState<string | null>(null);
	if (record && key !== seen) {
		setSeen(key);
		setForm((prev) => rebase(prev, record));
	}

	const changed = form
		? (Object.keys(form.draft) as (keyof D)[]).filter(
				(key) => !same(form.draft[key], form.seed[key]),
			)
		: [];

	return {
		draft: form?.draft ?? null,
		dirty: changed.length > 0,
		changed,
		setDraft: (draft: D) =>
			setForm((prev) => (prev ? { ...prev, draft } : prev)),
		saved: (sent: D) =>
			setForm((prev) => (prev ? { ...prev, seed: sent } : prev)),
	};
}
