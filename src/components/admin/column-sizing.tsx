import type { SortDir } from "@/components/admin/sorting";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp } from "lucide-react";
import type * as React from "react";
import { useCallback, useEffect, useState } from "react";

const MIN = 72;
const FIRST = 280;
const MIN_FIRST = 200;
const KEY = (table: string) => `admin.columns.v2.${table}`;
const OLD_KEY = (table: string) => `admin.columns.${table}`;

type Widths = Record<string, number>;

function readStored(table: string): Widths {
	try {
		window.localStorage.removeItem(OLD_KEY(table));
		const raw = window.localStorage.getItem(KEY(table));
		if (!raw) return {};
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return {};
		const out: Widths = {};
		for (const [k, v] of Object.entries(parsed)) {
			if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
		}
		return out;
	} catch {
		return {};
	}
}

function writeStored(table: string, widths: Widths) {
	try {
		if (Object.keys(widths).length === 0)
			window.localStorage.removeItem(KEY(table));
		else window.localStorage.setItem(KEY(table), JSON.stringify(widths));
	} catch {}
}

export type ColumnWidths = {
	width: (id: string) => number;
	set: (id: string, px: number) => void;
	reset: (id: string) => void;
};

const FIRST_ID = "__fill";

const floor = (id: string) => (id === FIRST_ID ? MIN_FIRST : MIN);

export function useColumnWidths(table: string, defaults: Widths): ColumnWidths {
	const [stored, setStored] = useState<Widths>({});

	useEffect(() => {
		setStored(readStored(table));
	}, [table]);

	const width = useCallback(
		(id: string) =>
			Math.max(
				floor(id),
				stored[id] ?? defaults[id] ?? (id === FIRST_ID ? FIRST : MIN),
			),
		[stored, defaults],
	);

	const set = useCallback(
		(id: string, px: number) => {
			setStored((prev) => {
				const out = { ...prev, [id]: Math.max(floor(id), Math.round(px)) };
				writeStored(table, out);
				return out;
			});
		},
		[table],
	);

	const reset = useCallback(
		(id: string) => {
			setStored((prev) => {
				const { [id]: _, ...out } = prev;
				writeStored(table, out);
				return out;
			});
		},
		[table],
	);

	return { width, set, reset };
}

function Grip({ cols, id }: { cols: ColumnWidths; id: string }) {
	const [dragging, setDragging] = useState(false);

	function onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
		if (e.button !== 0) return;
		e.preventDefault();
		const startX = e.clientX;
		const start = cols.width(id);
		const grip = e.currentTarget;
		grip.setPointerCapture(e.pointerId);
		setDragging(true);
		const table = grip.closest("table");
		if (table) table.style.minWidth = `${table.offsetWidth}px`;
		document.documentElement.setAttribute("data-resizing", "");

		const move = (ev: PointerEvent) =>
			cols.set(id, start + ev.clientX - startX);
		const up = () => {
			grip.removeEventListener("pointermove", move);
			grip.removeEventListener("pointerup", up);
			grip.removeEventListener("pointercancel", up);
			document.documentElement.removeAttribute("data-resizing");
			if (table) table.style.minWidth = "";
			setDragging(false);
		};
		grip.addEventListener("pointermove", move);
		grip.addEventListener("pointerup", up);
		grip.addEventListener("pointercancel", up);
	}

	return (
		<button
			type="button"
			aria-label="Resize column"
			title="Drag to resize. Double-click to reset."
			onPointerDown={onPointerDown}
			onDoubleClick={() => cols.reset(id)}
			onKeyDown={(e) => {
				const step = e.shiftKey ? 48 : 16;
				if (e.key === "ArrowLeft") cols.set(id, cols.width(id) - step);
				else if (e.key === "ArrowRight") cols.set(id, cols.width(id) + step);
				else if (e.key === "Backspace" || e.key === "Delete") cols.reset(id);
				else return;
				e.preventDefault();
			}}
			onClick={(e) => e.stopPropagation()}
			className="group/grip absolute inset-y-0 -right-1.5 z-10 w-3 cursor-col-resize touch-none select-none border-0 bg-transparent p-0 outline-none group-last/head:right-0"
		>
			<span
				className={cn(
					"absolute inset-y-1.5 left-1/2 w-0.5 -translate-x-1/2 transition-colors group-last/head:left-auto group-last/head:right-0 group-last/head:translate-x-0",
					dragging
						? "bg-foreground"
						: "bg-transparent group-hover/grip:bg-muted-foreground group-focus-visible/grip:bg-muted-foreground",
				)}
			/>
		</button>
	);
}

type HeadProps = React.ThHTMLAttributes<HTMLTableCellElement> & {
	cols: ColumnWidths;
};

export type SortControl = { dir: SortDir | null; onToggle: () => void };

export function ColumnHead({
	cols,
	id,
	sort,
	className,
	children,
	...props
}: HeadProps & { id: string; sort?: SortControl }) {
	const Arrow = sort?.dir === "asc" ? ArrowUp : ArrowDown;
	return (
		<TableHead
			data-col={id}
			style={{ width: cols.width(id) }}
			className={cn(
				"group/head relative",
				sort &&
					"transition-colors has-[[data-sort]:hover]:bg-hover-muted has-[[data-sort]:focus-visible]:bg-hover-muted",
				className,
			)}
			aria-sort={
				sort?.dir === "asc"
					? "ascending"
					: sort?.dir === "desc"
						? "descending"
						: undefined
			}
			{...props}
		>
			{sort ? (
				<button
					type="button"
					data-sort
					onClick={sort.onToggle}
					className={cn(
						"flex w-full min-w-0 cursor-pointer items-center gap-1 border-0 bg-transparent p-0 [text-align:inherit] [text-transform:inherit] outline-none transition-colors",
						"group-[.text-right]/head:flex-row-reverse hover:text-foreground focus-visible:text-foreground",
						"after:absolute after:inset-0 focus-visible:after:ring-1 focus-visible:after:ring-input-focus focus-visible:after:ring-inset",
						sort.dir && "text-foreground",
					)}
				>
					<span className="truncate">{children}</span>
					{sort.dir && <Arrow aria-hidden className="size-3 shrink-0" />}
				</button>
			) : (
				<span className="block truncate">{children}</span>
			)}
			<Grip cols={cols} id={id} />
		</TableHead>
	);
}

export function FillHead(props: HeadProps) {
	return <ColumnHead id={FIRST_ID} {...props} />;
}
