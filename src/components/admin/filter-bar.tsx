import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverAnchor,
	PopoverContent,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
	ArrowLeft,
	Building2,
	Check,
	ChevronRight,
	ListFilter,
	type LucideIcon,
	Search,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type FilterDef = {
	key: string;
	label: string;
	icon?: LucideIcon;
	options: Array<{ value: string; label: string }>;
	value: string[];
	onChange: (values: string[]) => void;
};

export function organizationFilter(
	rows: Array<{
		organizationId: string | null;
		organizationName: string | null;
	}>,
	value: string[],
	onChange: (values: string[]) => void,
): FilterDef {
	const seen = new Map<string, string>();
	for (const row of rows)
		if (row.organizationId && row.organizationName)
			seen.set(row.organizationId, row.organizationName);
	return {
		key: "org",
		label: "Organization",
		icon: Building2,
		value,
		onChange,
		options: [...seen.entries()]
			.sort((a, b) => a[1].localeCompare(b[1]))
			.map(([id, name]) => ({ value: id, label: name })),
	};
}

export const csv = {
	parse: (raw: string | undefined) =>
		raw ? raw.split(",").filter(Boolean) : [],
	format: (values: string[]) => (values.length ? values.join(",") : undefined),
};

export function FilterBar({
	q,
	onQ,
	filters = [],
	placeholder = "Search or filter...",
	className,
}: {
	q: string;
	onQ: (q: string) => void;
	filters?: FilterDef[];
	placeholder?: string;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const [pageKey, setPageKey] = useState<string | null>(null);
	const [optionText, setOptionText] = useState("");
	const inputRef = useRef<HTMLInputElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);

	const [text, setText] = useState(q);
	const sent = useRef(q);
	useEffect(() => {
		if (q !== sent.current) {
			sent.current = q;
			setText(q);
		}
	}, [q]);

	function type(next: string) {
		sent.current = next;
		setText(next);
		onQ(next);
	}

	const page = filters.find((f) => f.key === pageKey) ?? null;
	const applied = filters.filter((f) => f.value.length > 0);
	const hasPanel = filters.length > 0;

	function close() {
		setOpen(false);
		setPageKey(null);
		setOptionText("");
	}

	function enter(filter: FilterDef) {
		setPageKey(filter.key);
		setOptionText("");
		inputRef.current?.focus();
	}

	function leavePage() {
		setPageKey(null);
		setOptionText("");
		inputRef.current?.focus();
	}

	function focusPanel() {
		panelRef.current?.querySelector<HTMLElement>("[data-row]")?.focus();
	}

	const needle = optionText.trim().toLowerCase();
	const options = page
		? page.options.filter(
				(o) => !needle || o.label.toLowerCase().includes(needle),
			)
		: [];

	function toggle(filter: FilterDef, value: string) {
		filter.onChange(
			filter.value.includes(value)
				? filter.value.filter((v) => v !== value)
				: [...filter.value, value],
		);
	}

	return (
		<div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)}>
			<Popover
				open={open && hasPanel}
				onOpenChange={(next) => !next && close()}
			>
				<PopoverAnchor asChild>
					<div className="relative w-[320px]">
						<Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
						<input
							ref={inputRef}
							type="text"
							value={page ? optionText : text}
							placeholder={
								page ? `Search ${page.label.toLowerCase()}` : placeholder
							}
							onChange={(e) => {
								if (page) return setOptionText(e.target.value);
								type(e.target.value);
								setOpen(e.target.value === "");
							}}
							onFocus={() => setOpen(true)}
							onClick={() => setOpen(true)}
							onKeyDown={(e) => {
								if (e.key === "Escape") {
									if (page) leavePage();
									else if (open) close();
									else type("");
								} else if (e.key === "Backspace" && page && optionText === "") {
									e.preventDefault();
									leavePage();
								} else if (e.key === "Enter" && page) {
									e.preventDefault();
									const first = options[0];
									if (first) {
										toggle(page, first.value);
										setOptionText("");
									}
								} else if (e.key === "ArrowDown" && hasPanel) {
									e.preventDefault();
									setOpen(true);
									requestAnimationFrame(focusPanel);
								}
							}}
							className="h-9 w-full rounded-none border border-input bg-card pr-8 pl-9 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-input-focus"
						/>
						{(page ? optionText : text) && (
							<Button
								variant="icon"
								size="icon-2xs"
								aria-label="Clear"
								onClick={() => {
									if (page) setOptionText("");
									else type("");
									inputRef.current?.focus();
								}}
								className="absolute top-1/2 right-1.5 -translate-y-1/2"
							>
								<X />
							</Button>
						)}
					</div>
				</PopoverAnchor>

				<PopoverContent
					ref={panelRef}
					className="w-[var(--radix-popover-trigger-width)] p-1"
					onOpenAutoFocus={(e) => e.preventDefault()}
					onCloseAutoFocus={(e) => e.preventDefault()}
					onInteractOutside={(e) => {
						if (inputRef.current?.parentElement?.contains(e.target as Node))
							e.preventDefault();
					}}
					onKeyDown={(e) => {
						const rows = Array.from(
							panelRef.current?.querySelectorAll<HTMLElement>("[data-row]") ??
								[],
						);
						const index = rows.indexOf(document.activeElement as HTMLElement);
						if (e.key === "ArrowDown") {
							e.preventDefault();
							rows[Math.min(index + 1, rows.length - 1)]?.focus();
						} else if (e.key === "ArrowUp") {
							e.preventDefault();
							if (index <= 0) inputRef.current?.focus();
							else rows[index - 1]?.focus();
						} else if (e.key === "Escape") {
							if (page) leavePage();
							else {
								close();
								inputRef.current?.focus();
							}
						} else if (e.key === "Backspace" && page) {
							e.preventDefault();
							leavePage();
						}
					}}
				>
					{page ? (
						<>
							<div className="flex items-center">
								<button
									type="button"
									data-row
									onClick={leavePage}
									className="flex items-center gap-2 px-2.5 py-1.5 text-left text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
								>
									<ArrowLeft className="size-3" />
									{page.label}
								</button>
								{page.value.length > 0 && (
									<Button
										variant="text"
										size="2xs"
										className="ml-auto mr-1"
										onClick={() => page.onChange([])}
									>
										Clear
									</Button>
								)}
							</div>
							{options.length === 0 && (
								<div className="px-2.5 py-4 text-center text-[13px] text-muted-foreground">
									Nothing matches.
								</div>
							)}
							<div className="max-h-[280px] overflow-y-auto">
								{options.map((option) => (
									<Row
										key={option.value}
										checked={page.value.includes(option.value)}
										onClick={() => toggle(page, option.value)}
									>
										{option.label}
									</Row>
								))}
							</div>
						</>
					) : (
						<>
							<div className="px-2.5 pt-2 pb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
								Filter by
							</div>
							{filters.map((filter) => (
								<Row key={filter.key} onClick={() => enter(filter)}>
									<span className="flex-1">{filter.label}</span>
									{filter.value.length > 0 && (
										<span className="text-[12px] text-muted-foreground tabular-nums">
											{filter.value.length}
										</span>
									)}
									<ChevronRight className="size-3.5 text-muted-foreground" />
								</Row>
							))}
						</>
					)}
				</PopoverContent>
			</Popover>

			{applied.map((filter) => (
				<Chip
					key={filter.key}
					icon={filter.icon}
					label={filter.label}
					value={filter.value
						.map((v) => filter.options.find((o) => o.value === v)?.label ?? v)
						.join(", ")}
					onEdit={() => {
						setPageKey(filter.key);
						setOpen(true);
						inputRef.current?.focus();
					}}
					onClear={() => filter.onChange([])}
				/>
			))}
		</div>
	);
}

function Row({
	children,
	onClick,
	checked,
}: {
	children: React.ReactNode;
	onClick: () => void;
	checked?: boolean;
}) {
	return (
		<button
			type="button"
			data-row
			onClick={onClick}
			className="flex w-full cursor-pointer items-center gap-2.5 rounded-none px-2.5 py-2 text-left text-[13px] text-foreground outline-none transition-colors hover:bg-hover-accent focus-visible:bg-hover-accent"
		>
			{children}
			{checked !== undefined && (
				<Check
					className={cn(
						"ml-auto size-3.5 shrink-0",
						checked ? "opacity-100" : "opacity-0",
					)}
				/>
			)}
		</button>
	);
}

function Chip({
	icon: Icon = ListFilter,
	label,
	value,
	onEdit,
	onClear,
}: {
	icon?: LucideIcon;
	label: string;
	value: string;
	onEdit: () => void;
	onClear: () => void;
}) {
	return (
		<span className="inline-flex h-9 max-w-full items-center gap-1 rounded-full border border-border bg-secondary py-1 pr-1 pl-1 text-[13px]">
			<button
				type="button"
				onClick={onEdit}
				className="flex h-full shrink-0 cursor-pointer items-center gap-2 rounded-full pr-1 pl-2.5 text-foreground outline-none hover:text-foreground focus-visible:text-foreground"
			>
				<Icon className="size-3.5 text-muted-foreground" />
				{label}
			</button>
			<button
				type="button"
				onClick={onEdit}
				className="flex h-full min-w-0 cursor-pointer items-center rounded-full bg-background px-3 text-foreground outline-none transition-colors hover:bg-panel focus-visible:bg-panel"
			>
				<span className="truncate">{value}</span>
			</button>
			<Button
				variant="icon"
				size="icon-2xs"
				onClick={onClear}
				aria-label={`Clear ${label}`}
				className="ml-0.5"
			>
				<X className="size-3" />
			</Button>
		</span>
	);
}
