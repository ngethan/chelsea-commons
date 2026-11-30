import {
	ColumnHead,
	FillHead,
	useColumnWidths,
} from "@/components/admin/column-sizing";
import {
	Empty,
	ListTable,
	PageScroll,
	RowsSkeleton,
	type SkeletonCell,
	TableFoot,
} from "@/components/admin/primitives";
import { type RowAction, RowMenu } from "@/components/admin/row-menu";
import type {
	Sort,
	SortDir,
	SortState,
	Sortable,
} from "@/components/admin/sorting";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import { keepPreviousData } from "@tanstack/react-query";
import { X } from "lucide-react";
import type * as React from "react";
import { useCallback, useMemo, useState } from "react";

export type Column<T> = {
	id: string;
	head: string;
	width?: number;
	className?: string;
	skeleton: SkeletonCell;
	sort?: ((row: T) => Sortable) | true;
	cell: (row: T) => React.ReactNode;
	cellClassName?: string;
};

export function useColumns<T>(table: string, columns: Column<T>[]) {
	const defaults = useMemo(
		() =>
			Object.fromEntries(
				columns.flatMap((c) => (c.width ? [[c.id, c.width]] : [])),
			),
		[columns],
	);
	return useColumnWidths(table, defaults);
}

export function sortersOf<T>(columns: Column<T>[]) {
	return Object.fromEntries(
		columns.flatMap((c) =>
			typeof c.sort === "function" ? [[c.id, c.sort]] : [],
		),
	) as Record<string, (row: T) => Sortable>;
}

export function sortOf<K extends string>(
	sort: Sort,
	keys: readonly K[],
): { key: K; dir: SortDir } | null {
	const key = keys.find((k) => k === sort?.key);
	return sort && key ? { key, dir: sort.dir } : null;
}

export const paged = {
	getNextPageParam: (page: { nextCursor: string | null }) => page.nextCursor,
	placeholderData: keepPreviousData,
};

export function toggled(ticked: ReadonlySet<string>, id: string) {
	const next = new Set(ticked);
	if (next.has(id)) next.delete(id);
	else next.add(id);
	return next;
}

export type Target<F> = { ids: string[] } | { filter: F; except: string[] };
export type Ticks<F> = {
	all: boolean;
	ids: ReadonlySet<string>;
	filter: F;
	shape: string;
};

export function pagedSelectionOf(
	ticks: Pick<Ticks<unknown>, "all" | "ids">,
	loaded: readonly { id: string }[],
	matching: number,
) {
	const marked = loaded.filter((row) => ticks.ids.has(row.id)).length;
	const count = ticks.all ? Math.max(0, matching - marked) : marked;
	return { count, all: count > 0 && count === matching };
}

export function selectionTarget<F>(
	ticks: Ticks<F>,
	loaded: readonly { id: string }[],
	matching: number,
): Target<F> {
	if (ticks.all && loaded.length < matching)
		return { filter: ticks.filter, except: [...ticks.ids] };
	return {
		ids: loaded
			.filter((row) => ticks.all !== ticks.ids.has(row.id))
			.map((row) => row.id),
	};
}

export function useListSelection<F>(
	loaded: readonly { id: string }[],
	{
		matching,
		filter,
		settled,
	}: { matching: number; filter: F; settled: boolean },
) {
	const shape = JSON.stringify(filter);
	const none = (): Ticks<F> => ({ all: false, ids: new Set(), filter, shape });
	const [ticks, setTicks] = useState<Ticks<F>>(none);
	if (ticks.all && ticks.shape !== shape) setTicks(none());
	const { count, all } = useMemo(
		() => pagedSelectionOf(ticks, loaded, matching),
		[ticks, loaded, matching],
	);
	return {
		count,
		all,
		ready: settled,
		has: (id: string) => ticks.all !== ticks.ids.has(id),
		toggle: (id: string) =>
			setTicks((prev) => ({ ...prev, ids: toggled(prev.ids, id) })),
		setAll: (on: boolean) => setTicks(on ? { ...none(), all: true } : none()),
		clear: () => setTicks(none()),
		target: () => selectionTarget(ticks, loaded, matching),
	};
}

export type Selection = ReturnType<typeof useListSelection<unknown>>;

export function useSettledSearch(q: string | undefined) {
	const now = q?.trim() || undefined;
	const settled = useDebouncedValue(now, 250);
	return [settled, now !== settled] as const;
}

type Page = {
	rows: { id: string }[];
	counts: { matching: number; total: number } | null;
};

export function usePagedList<P extends Page, F>(
	list: {
		data?: { pages: P[] };
		hasNextPage: boolean;
		isFetchingNextPage: boolean;
		fetchNextPage: () => unknown;
		isLoading: boolean;
		isPlaceholderData: boolean;
	},
	filter: F,
	typing: boolean,
) {
	const rows = useMemo(
		(): P["rows"] => list.data?.pages.flatMap((page) => page.rows) ?? [],
		[list.data],
	);
	const counts: P["counts"] | undefined = list.data?.pages[0]?.counts;
	const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
	const more = useCallback(() => {
		if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
	}, [hasNextPage, isFetchingNextPage, fetchNextPage]);
	const selection = useListSelection(rows, {
		matching: counts?.matching ?? 0,
		filter,
		settled: !typing && !list.isPlaceholderData,
	});
	const onScroll = (e: React.UIEvent<HTMLElement>) => {
		const el = e.currentTarget;
		if (el.scrollHeight - el.scrollTop - el.clientHeight < 800) more();
	};
	return { rows, counts, more, onScroll, selection, loading: list.isLoading };
}

export function ListHead<T>({
	columns,
	cols,
	sorting,
	selection,
	selectLabel = "Select everything shown",
}: {
	columns: Column<T>[];
	cols: ReturnType<typeof useColumnWidths>;
	sorting?: SortState;
	selection?: Selection;
	selectLabel?: string;
}) {
	return (
		<TableHeader>
			<TableRow>
				{selection && (
					<TableHead data-tick>
						<Checkbox
							aria-label={selectLabel}
							disabled={!selection.ready}
							checked={selection.all}
							onCheckedChange={(checked) => selection.setAll(checked === true)}
						/>
					</TableHead>
				)}
				{columns.map((column) =>
					column.width === undefined ? (
						<FillHead key={column.id} cols={cols} className={column.className}>
							{column.head}
						</FillHead>
					) : (
						<ColumnHead
							key={column.id}
							cols={cols}
							id={column.id}
							sort={column.sort && sorting?.on(column.id)}
							className={column.className}
						>
							{column.head}
						</ColumnHead>
					),
				)}
			</TableRow>
		</TableHeader>
	);
}

export function ListSkeleton<T>({
	columns,
	tick,
	rows,
}: {
	columns: Column<T>[];
	tick?: boolean;
	rows?: number;
}) {
	return (
		<RowsSkeleton
			rows={rows}
			cells={[
				...(tick ? (["tick"] as const) : []),
				...columns.map((c) => ({ kind: c.skeleton, className: c.className })),
			]}
		/>
	);
}

function titleIfCut(e: React.PointerEvent<HTMLElement>) {
	const cell = e.currentTarget;
	const cut =
		cell.scrollWidth > cell.clientWidth
			? [cell]
			: [...cell.querySelectorAll<HTMLElement>("*")].filter(
					(el) => el.scrollWidth > el.clientWidth,
				);
	const text = cut.map((el) => el.innerText.replace(/\s*\n+\s*/g, " · "));
	if (text.length) cell.title = text.join(" · ");
	else cell.removeAttribute("title");
}

export function ListRow<T extends { id: string }>({
	row,
	columns,
	selection,
	selectLabel,
	lit,
	className,
	...props
}: Omit<React.ComponentProps<typeof TableRow>, "children"> & {
	row: T;
	columns: Column<T>[];
	selection?: Selection;
	selectLabel?: string;
	lit?: boolean;
}) {
	const ticked = selection?.has(row.id) ?? false;
	return (
		<TableRow
			className={cn("cursor-pointer", className)}
			{...props}
			data-state={ticked || lit ? "selected" : undefined}
		>
			{selection && (
				<TableCell
					data-tick
					onClick={(e) => {
						e.stopPropagation();
						selection.toggle(row.id);
					}}
				>
					<Checkbox
						checked={ticked}
						onCheckedChange={() => selection.toggle(row.id)}
						onClick={(e) => e.stopPropagation()}
						aria-label={selectLabel}
					/>
				</TableCell>
			)}
			{columns.map((column) => (
				<TableCell
					key={column.id}
					className={cn(column.className, column.cellClassName)}
					onPointerEnter={titleIfCut}
				>
					{column.cell(row) ?? "—"}
				</TableCell>
			))}
		</TableRow>
	);
}

export function SelectionBar({
	selection,
	children,
}: {
	selection: Selection;
	children: React.ReactNode;
}) {
	return (
		<div className="flex h-12 shrink-0 items-center gap-3 border-t border-border bg-panel px-4 md:px-8">
			<div className="-ml-1.5 flex items-center gap-1.5">
				<Button
					variant="icon"
					size="icon-2xs"
					aria-label="Clear selection"
					onClick={selection.clear}
				>
					<X />
				</Button>
				<span className="text-[13px] leading-none tabular-nums">
					{selection.count} selected
				</span>
			</div>
			<fieldset
				disabled={!selection.ready}
				className="ml-auto flex items-center gap-2"
			>
				{children}
			</fieldset>
		</div>
	);
}

export function PagedList<R extends { id: string }>({
	list,
	columns,
	cols,
	sorting,
	noun,
	empty,
	selectAllLabel = "Select everybody matching",
	rowLabel,
	rowActions,
	onOpen,
	onWarm,
	lit,
	bulk,
	foot,
	skeletonRows = 8,
}: {
	list: {
		rows: R[];
		counts?: { matching: number; total: number } | null;
		loading: boolean;
		selection: Selection;
		onScroll?: (e: React.UIEvent<HTMLElement>) => void;
	};
	columns: Column<R>[];
	cols: ReturnType<typeof useColumnWidths>;
	sorting?: SortState;
	noun: string;
	empty: string;
	selectAllLabel?: string;
	rowLabel: (row: R) => string;
	rowActions: (row: R) => RowAction[];
	onOpen: (row: R) => void;
	onWarm?: (row: R) => void;
	lit?: (row: R) => boolean;
	bulk: React.ReactNode;
	foot?: React.ReactNode;
	skeletonRows?: number;
}) {
	const { rows, counts, selection } = list;
	return (
		<>
			<PageScroll onScroll={list.onScroll}>
				<ListTable>
					<ListHead
						columns={columns}
						cols={cols}
						sorting={sorting}
						selection={selection}
						selectLabel={selectAllLabel}
					/>
					<TableBody>
						{list.loading && (
							<ListSkeleton columns={columns} tick rows={skeletonRows} />
						)}
						{rows.map((row) => (
							<RowMenu key={row.id} actions={rowActions(row)}>
								<ListRow
									row={row}
									columns={columns}
									selection={selection}
									selectLabel={`Select ${rowLabel(row)}`}
									lit={lit?.(row)}
									onClick={() => onOpen(row)}
									onPointerEnter={onWarm && (() => onWarm(row))}
								/>
							</RowMenu>
						))}
					</TableBody>
				</ListTable>
				{!list.loading && rows.length === 0 && <Empty>{empty}</Empty>}
			</PageScroll>
			{selection.count > 0 ? (
				<SelectionBar selection={selection}>{bulk}</SelectionBar>
			) : (
				<TableFoot
					shown={counts?.matching ?? 0}
					total={counts?.total ?? 0}
					noun={noun}
				>
					{foot}
				</TableFoot>
			)}
		</>
	);
}
