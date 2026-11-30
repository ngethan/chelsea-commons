import { Badge, type Tone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";
import { type ContactStatus, STATUS_LABEL } from "@/lib/status";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type * as React from "react";

export function Page({ className, ...props }: React.ComponentProps<"div">) {
	return (
		<div className={cn("flex min-h-0 flex-1 flex-col", className)} {...props} />
	);
}

export type Crumb = {
	label: string;
	to?: string;
	search?: Record<string, string | undefined>;
};

export function PageHead({
	title,
	crumbs,
	leading,
	meta,
	toolbar,
	actions,
	loading,
}: {
	title: string;
	leading?: React.ReactNode;
	crumbs?: Crumb[];
	meta?: React.ReactNode;
	toolbar?: React.ReactNode;
	actions?: React.ReactNode;
	loading?: boolean;
}) {
	return (
		<div className="shrink-0 border-b border-border">
			<div className="flex items-end justify-between gap-4 px-4 pt-10 pb-7 md:px-8">
				<div className="min-w-0">
					{crumbs && crumbs.length > 0 && (
						<nav
							aria-label="Breadcrumb"
							className="mb-3 flex items-center gap-1 text-[13px] text-muted-foreground"
						>
							{crumbs.map((crumb, i) => (
								<span
									key={crumb.to ?? crumb.label}
									className="flex min-w-0 items-center gap-1"
								>
									{i > 0 && (
										<ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
									)}
									{crumb.to ? (
										<Link
											to={crumb.to}
											search={crumb.search}
											activeOptions={{ exact: true }}
											className="rounded-md px-1 py-0.5 -mx-1 no-underline transition-colors hover:bg-hover-muted hover:text-foreground"
										>
											{crumb.label}
										</Link>
									) : loading ? (
										<Skeleton className="h-3.5 w-28" />
									) : (
										<span
											aria-current="page"
											className="truncate text-foreground"
										>
											{crumb.label}
										</span>
									)}
								</span>
							))}
						</nav>
					)}
					<div className="flex min-w-0 items-end gap-4">
						{leading}
						<div className="min-w-0">
							{loading ? (
								<Skeleton className="h-8 w-[22rem] max-w-full" />
							) : (
								<h1 className="truncate text-[32px] font-medium leading-none tracking-[-0.02em]">
									{title}
								</h1>
							)}
							{meta && (
								<div className="mt-2.5 text-[13px] text-muted-foreground">
									{meta}
								</div>
							)}
						</div>
					</div>
				</div>
				{actions && (
					<div className="flex shrink-0 items-center gap-2">{actions}</div>
				)}
			</div>
			{toolbar && (
				<div className="flex items-center gap-2 border-t border-border px-4 py-2.5 md:px-8">
					{toolbar}
				</div>
			)}
		</div>
	);
}

export function PageScroll({
	className,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			className={cn("min-h-0 flex-1 overflow-auto", className)}
			{...props}
			onScroll={(e) => {
				e.currentTarget.toggleAttribute(
					"data-scrolled-x",
					e.currentTarget.scrollLeft > 0,
				);
				props.onScroll?.(e);
			}}
		/>
	);
}

export function PageBody({ className, ...props }: React.ComponentProps<"div">) {
	return <div className={cn("px-4 py-8 md:px-8", className)} {...props} />;
}

export function ListTable({
	className,
	...props
}: React.ComponentProps<"table">) {
	return (
		<table
			className={cn(
				"list-table w-full table-fixed border-separate border-spacing-0 text-[13.5px]",
				className,
			)}
			{...props}
		/>
	);
}

export function TableFoot({
	shown,
	total,
	noun,
	children,
}: {
	shown: number;
	total: number;
	noun: string;
	children?: React.ReactNode;
}) {
	const extras = Array.isArray(children)
		? children.filter(Boolean)
		: children
			? [children]
			: [];
	return (
		<div className="flex h-11 shrink-0 items-center justify-end gap-2.5 border-t border-border px-4 text-[12.5px] text-muted-foreground tabular-nums md:px-8">
			<span>
				{shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`}
			</span>
			{extras.map((extra, index) => (
				<span key={index} className="flex items-center gap-2.5">
					<span className="text-muted-foreground/50">·</span>
					{extra}
				</span>
			))}
		</div>
	);
}

export function FilterTabs<T extends string>({
	value,
	onChange,
	options,
}: {
	value: T;
	onChange: (value: T) => void;
	options: Array<{ value: T; label: string; count?: number }>;
}) {
	return (
		<div className="flex items-center gap-0.5">
			{options.map((option) => {
				const active = option.value === value;
				return (
					<button
						key={option.value}
						type="button"
						aria-pressed={active}
						onClick={() => onChange(option.value)}
						className={cn(
							"flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12.5px] transition-colors",
							active
								? "bg-secondary text-foreground"
								: "text-muted-foreground hover:bg-hover-muted hover:text-foreground",
						)}
					>
						{option.label}
						{option.count !== undefined && (
							<span
								className={cn(
									"text-[10.5px] tabular-nums",
									active ? "text-muted-foreground" : "text-muted-foreground/70",
								)}
							>
								{option.count}
							</span>
						)}
					</button>
				);
			})}
		</div>
	);
}

const STATUS_TONE: Record<ContactStatus, Tone> = {
	prospect: "neutral",
	in_conversation: "primary",
	committed: "success",
	passed: "neutral",
};

const TONE_TEXT: Record<Tone, string> = {
	neutral: "text-muted-foreground",
	primary: "text-primary",
	success: "text-success",
	warning: "text-warning",
};

export function Tinted({
	tone,
	className,
	...props
}: React.ComponentProps<"span"> & { tone: Tone }) {
	return <span className={cn(TONE_TEXT[tone], className)} {...props} />;
}

export function StatusText({
	status,
	className,
}: {
	status: ContactStatus;
	className?: string;
}) {
	return (
		<Tinted tone={STATUS_TONE[status]} className={className}>
			{STATUS_LABEL[status]}
		</Tinted>
	);
}

export function StatusBadge({
	status,
	className,
}: {
	status: ContactStatus;
	className?: string;
}) {
	return (
		<Badge tone={STATUS_TONE[status]} className={className}>
			{STATUS_LABEL[status]}
		</Badge>
	);
}

export function Mono({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			className={cn("font-mono text-[11.5px] text-muted-foreground", className)}
			{...props}
		/>
	);
}

export function H2({
	children,
	right,
	className,
}: {
	children: React.ReactNode;
	right?: React.ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn("mb-4 flex h-6 items-center gap-2 last:mb-0", className)}
		>
			<h2 className="font-medium text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
				{children}
			</h2>
			{right && <div className="ml-auto flex items-center">{right}</div>}
		</div>
	);
}

export const panel = "border border-border bg-card";

export function SectionSkeleton({ rows = 2 }: { rows?: number }) {
	return (
		<div className={cn("flex flex-col gap-3 px-4 py-4", panel)}>
			{Array.from({ length: rows }, (_, i) => (
				<Skeleton
					key={i}
					className="h-3.5"
					style={{ width: `${45 + ((i * 23) % 40)}%` }}
				/>
			))}
		</div>
	);
}

export function Empty({ children }: { children: React.ReactNode }) {
	return (
		<div className="px-4 py-10 text-center text-[13px] text-muted-foreground">
			{children}
		</div>
	);
}

export type SkeletonCell =
	| "tick"
	| "person"
	| "lines"
	| "text"
	| "mono"
	| "number"
	| "date"
	| "faces"
	| "pills"
	| "none";

type SkeletonCellSpec =
	| SkeletonCell
	| {
			kind: SkeletonCell;
			className?: string;
	  };

const vary = (r: number, c: number, from: number, span: number) =>
	`${from + ((r * 7 + c * 13) % span)}%`;

function TwoLines({ r, c }: { r: number; c: number }) {
	return (
		<div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
			<Skeleton className="h-3.5" style={{ width: vary(r, c, 35, 30) }} />
			<Skeleton className="h-3" style={{ width: vary(r, c + 1, 25, 30) }} />
		</div>
	);
}

function SkeletonShape({
	kind,
	r,
	c,
}: {
	kind: SkeletonCell;
	r: number;
	c: number;
}) {
	switch (kind) {
		case "tick":
			return (
				<div className="size-4 animate-pulse rounded-[3px] border-[1.5px] border-input-focus/60" />
			);
		case "person":
			return (
				<div className="flex h-9 items-center gap-2.5">
					<Skeleton className="size-9 shrink-0 rounded-full" />
					<TwoLines r={r} c={c} />
				</div>
			);
		case "lines":
			return (
				<div className="flex h-9 items-center">
					<TwoLines r={r} c={c} />
				</div>
			);
		case "text":
			return (
				<div className="flex h-5 items-center">
					<Skeleton className="h-3.5" style={{ width: vary(r, c, 30, 45) }} />
				</div>
			);
		case "mono":
			return (
				<div className="flex h-5 items-center">
					<Skeleton className="h-3" style={{ width: vary(r, c, 40, 35) }} />
				</div>
			);
		case "number":
			return (
				<div className="flex h-5 items-center">
					<Skeleton className="h-3.5 w-6" />
				</div>
			);
		case "date":
			return (
				<div className="flex h-5 items-center">
					<Skeleton className="h-3.5 w-14" />
				</div>
			);
		case "faces":
			return (
				<div className="flex h-5 items-center">
					{Array.from({ length: 2 + (r % 2) }, (_, i) => (
						<Skeleton
							key={i}
							className="size-5 rounded-full ring-2 ring-background"
							style={{ marginLeft: i ? -6 : 0 }}
						/>
					))}
				</div>
			);
		case "pills":
			return (
				<div className="flex h-5 items-center gap-1">
					<Skeleton className="h-5 w-12 rounded-full" />
					{r % 3 !== 0 && <Skeleton className="h-5 w-16 rounded-full" />}
				</div>
			);
		case "none":
			return <div className="h-5" />;
	}
}

export function RowsSkeleton({
	rows = 6,
	cells,
}: {
	rows?: number;
	cells: SkeletonCellSpec[];
}) {
	const specs = cells.map((cell) =>
		typeof cell === "string" ? { kind: cell, className: undefined } : cell,
	);
	return (
		<>
			{Array.from({ length: rows }, (_, r) => (
				<TableRow key={r} aria-hidden className="hover:bg-transparent">
					{specs.map((cell, c) => (
						<TableCell
							key={c}
							data-tick={cell.kind === "tick" ? true : undefined}
							className={cell.className}
						>
							<SkeletonShape kind={cell.kind} r={r} c={c} />
						</TableCell>
					))}
				</TableRow>
			))}
		</>
	);
}
