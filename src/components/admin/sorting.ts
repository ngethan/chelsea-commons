export type SortDir = "asc" | "desc";
export type Sort = { key: string; dir: SortDir } | null;

export function parseSort(raw: string | undefined): Sort {
	if (!raw) return null;
	const at = raw.lastIndexOf(":");
	if (at <= 0) return null;
	const key = raw.slice(0, at);
	const dir = raw.slice(at + 1);
	return dir === "asc" || dir === "desc" ? { key, dir } : null;
}

export function encodeSort(sort: Sort): string | undefined {
	return sort ? `${sort.key}:${sort.dir}` : undefined;
}

export function nextSort(current: Sort, key: string): Sort {
	if (current?.key !== key) return { key, dir: "desc" };
	return current.dir === "desc" ? { key, dir: "asc" } : null;
}

export function sortControl(
	raw: string | undefined,
	write: (raw: string | undefined) => void,
	fallback?: string,
) {
	const sort = parseSort(raw) ?? parseSort(fallback);
	const toggle = (key: string) => {
		const next =
			nextSort(sort, key) ?? (fallback ? { key, dir: "desc" } : null);
		const encoded = encodeSort(next);
		write(encoded === fallback ? undefined : encoded);
	};

	const on = (key: string) => ({
		dir: sort?.key === key ? sort.dir : null,
		onToggle: () => toggle(key),
	});

	return { sort, toggle, on };
}

export type SortState = ReturnType<typeof sortControl>;

export type Sortable = number | string | Date | null | undefined;

export function sortRows<T>(
	rows: T[],
	sort: Sort,
	accessors: Record<string, (row: T) => Sortable>,
): T[] {
	if (!sort) return rows;
	const read = accessors[sort.key];
	if (!read) return rows;
	const sign = sort.dir === "asc" ? 1 : -1;
	const value = (row: T): number | string | null => {
		const v = read(row);
		if (v === null || v === undefined || v === "") return null;
		if (v instanceof Date) return v.getTime();
		if (typeof v === "string" && Number.isNaN(Number(v))) {
			const t = Date.parse(v);
			return Number.isNaN(t) ? v : t;
		}
		return typeof v === "string" ? Number(v) : v;
	};
	return rows
		.map((row, index) => ({ row, index, v: value(row) }))
		.sort((a, b) => {
			if (a.v === null && b.v === null) return a.index - b.index;
			if (a.v === null) return 1;
			if (b.v === null) return -1;
			const c = a.v < b.v ? -1 : a.v > b.v ? 1 : 0;
			return c === 0 ? a.index - b.index : c * sign;
		})
		.map((x) => x.row);
}
