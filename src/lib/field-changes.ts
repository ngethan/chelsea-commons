export function display(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	if (Array.isArray(value)) return value.length ? value.join(", ") : null;
	if (value instanceof Date) return value.toISOString();
	if (typeof value === "object") {
		const ref = value as { id?: string; name?: string };
		return ref.name ?? ref.id ?? null;
	}
	return String(value);
}

export function changedFields(
	before: Record<string, unknown> | null,
	after: Record<string, unknown>,
	fields: string[],
): Array<{ field: string; from: string | null; to: string | null }> {
	return fields.flatMap((field) => {
		if (after[field] === undefined) return [];
		const to = display(after[field]);
		const from = before ? display(before[field]) : null;
		return before && from === to ? [] : [{ field, from, to }];
	});
}
