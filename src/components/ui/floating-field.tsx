"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { SelectContent, SelectItem } from "@/components/ui/select";
import { dateOfDay, dayOf, formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
	CalendarDays,
	Check,
	ChevronDown,
	ChevronsUpDown,
	Eye,
	EyeOff,
	Plus,
	X,
} from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";
import { useId, useRef, useState } from "react";

const box =
	"relative flex w-full min-w-0 items-center rounded-none border border-input bg-card transition-colors has-[:focus-visible]:border-input-focus has-[[aria-invalid=true]]:border-destructive data-[open=true]:border-input-focus";

const control =
	"fl-input peer h-14 w-full bg-transparent px-3.5 pt-5 pb-1.5 text-[14px] text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-60";

type FloatingInputProps = Omit<
	React.ComponentProps<"input">,
	"placeholder" | "className"
> & {
	label: string;
	error?: string | null;
	className?: string;
	trailing?: React.ReactNode;
};

export function FloatingInput({
	label,
	error,
	className,
	id,
	trailing,
	...props
}: FloatingInputProps) {
	const generated = useId();
	const inputId = id ?? generated;
	const errorId = `${inputId}-error`;

	return (
		<div className={cn("flex flex-col gap-1.5", className)}>
			<div className={box}>
				<input
					{...props}
					id={inputId}
					placeholder=" "
					aria-invalid={!!error || undefined}
					aria-describedby={error ? errorId : undefined}
					className={cn(control, trailing && "pr-12")}
				/>
				<label htmlFor={inputId} className="fl-label">
					{label}
				</label>
				{trailing && (
					<div className="absolute inset-y-0 right-2 flex items-center">
						{trailing}
					</div>
				)}
			</div>
			{error && (
				<p id={errorId} role="alert" className="text-[12px] text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}

type FloatingPasswordProps = Omit<FloatingInputProps, "type" | "trailing"> & {
	shown?: boolean;
	onShownChange?: (shown: boolean) => void;
};

export function FloatingPassword({
	shown,
	onShownChange,
	...props
}: FloatingPasswordProps) {
	const [own, setOwn] = useState(false);
	const visible = shown ?? own;
	const toggle = () => (onShownChange ?? setOwn)(!visible);

	return (
		<FloatingInput
			{...props}
			type={visible ? "text" : "password"}
			trailing={
				<Button
					type="button"
					variant="icon"
					size="icon-xs"
					aria-label={visible ? "Hide password" : "Show password"}
					aria-pressed={visible}
					onClick={toggle}
				>
					{visible ? <EyeOff /> : <Eye />}
				</Button>
			}
		/>
	);
}

type FloatingTextareaProps = Omit<
	React.ComponentProps<"textarea">,
	"placeholder" | "className"
> & {
	label: string;
	error?: string | null;
	className?: string;
};

export function FloatingTextarea({
	label,
	error,
	className,
	id,
	rows = 3,
	...props
}: FloatingTextareaProps) {
	const generated = useId();
	const areaId = id ?? generated;
	const errorId = `${areaId}-error`;

	return (
		<div className={cn("flex flex-col gap-1.5", className)}>
			<div className={box}>
				<textarea
					{...props}
					id={areaId}
					rows={rows}
					placeholder=" "
					aria-invalid={!!error || undefined}
					aria-describedby={error ? errorId : undefined}
					className="fl-input fl-area peer w-full resize-y bg-transparent px-3.5 pt-6 pb-2 text-[14px] leading-relaxed text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-60"
				/>
				<label htmlFor={areaId} className="fl-label">
					{label}
				</label>
			</div>
			{error && (
				<p id={errorId} role="alert" className="text-[12px] text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}

export function FieldButton({
	label,
	floated,
	open,
	className,
	children,
	...props
}: React.ComponentProps<"div"> & {
	label: string;
	floated: boolean;
	open: boolean;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: see above; the nested remove buttons rule out a <button> here.
		<div
			role="button"
			tabIndex={0}
			{...props}
			aria-haspopup="listbox"
			aria-expanded={open}
			data-open={open}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					if (!open) e.currentTarget.click();
				}
			}}
			className={cn(
				box,
				"h-14 cursor-pointer px-3.5 pt-5 pb-1.5 text-left outline-none focus-visible:border-input-focus",
				className,
			)}
		>
			{children}
			<span className={cn("fl-label", floated && "fl-up")}>{label}</span>
		</div>
	);
}

export type FieldOption = {
	value: string;
	label: string;
	hint?: string | null;
};

export function FloatingSelect<V extends string>({
	label,
	value,
	onChange,
	options,
	className,
	disabled,
}: {
	label: string;
	value: V;
	onChange: (value: V) => void;
	options: Array<FieldOption & { value: V }>;
	className?: string;
	disabled?: boolean;
}) {
	const [open, setOpen] = useState(false);
	const selected = options.find((o) => o.value === value);

	return (
		<SelectPrimitive.Root
			value={value}
			onValueChange={(next) => onChange(next as V)}
			open={open}
			onOpenChange={setOpen}
			disabled={disabled}
		>
			<SelectPrimitive.Trigger
				data-open={open}
				className={cn(
					box,
					"h-14 cursor-pointer justify-between px-3.5 pt-5 pb-1.5 text-left text-[14px] text-foreground outline-none",
					"disabled:cursor-not-allowed disabled:opacity-60",
					className,
				)}
			>
				<span className="truncate pr-6">{selected?.label ?? ""}</span>
				<SelectPrimitive.Icon asChild>
					<ChevronDown className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
				</SelectPrimitive.Icon>
				<span className={cn("fl-label", (selected || open) && "fl-up")}>
					{label}
				</span>
			</SelectPrimitive.Trigger>
			<SelectContent>
				{options.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</SelectPrimitive.Root>
	);
}

export function FloatingCombobox({
	label,
	value,
	onChange,
	options,
	clearLabel,
	searchPlaceholder = "Search",
	onCreate,
	disabled,
	className,
}: {
	label: string;
	value: string | null;
	onChange: (value: string | null) => void;
	options: FieldOption[];
	disabled?: boolean;
	clearLabel?: string;
	searchPlaceholder?: string;
	onCreate?: (text: string) => void;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const [text, setText] = useState("");
	const selected = options.find((o) => o.value === value) ?? null;
	const typed = text.trim();
	const exact = options.some(
		(o) => o.label.toLowerCase() === typed.toLowerCase(),
	);

	function pick(next: string | null) {
		onChange(next);
		setOpen(false);
	}

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) setText("");
			}}
		>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-haspopup="listbox"
					aria-expanded={open}
					data-open={open}
					disabled={disabled}
					className={cn(
						box,
						"h-14 cursor-pointer justify-between px-3.5 pt-5 pb-1.5 text-left text-[14px] text-foreground outline-none",
						className,
					)}
				>
					<span className="truncate pr-6">{selected?.label ?? ""}</span>
					<ChevronsUpDown className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
					<span className={cn("fl-label", (selected || open) && "fl-up")}>
						{label}
					</span>
				</button>
			</PopoverTrigger>
			<PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
				<Command loop>
					<CommandInput
						value={text}
						onValueChange={setText}
						placeholder={searchPlaceholder}
						className="text-[13px]"
					/>
					<CommandList className="max-h-[260px]">
						<CommandEmpty>Nothing matches.</CommandEmpty>
						<CommandGroup>
							{onCreate && typed && !exact && (
								<CommandItem
									value={`create ${typed}`}
									onSelect={() => {
										onCreate(typed);
										setOpen(false);
									}}
								>
									<Plus className="size-3.5" />
									<span className="truncate">Create “{typed}”</span>
								</CommandItem>
							)}
							{clearLabel && (
								<CommandItem
									value="__none__"
									onSelect={() => pick(null)}
									className="text-muted-foreground"
								>
									<span className="min-w-0 flex-1 truncate">{clearLabel}</span>
									<Check
										className={cn(
											"size-3.5 shrink-0",
											value === null ? "opacity-100" : "opacity-0",
										)}
									/>
								</CommandItem>
							)}
							{options.map((option) => (
								<CommandItem
									key={option.value}
									value={`${option.label} ${option.hint ?? ""} ${option.value}`}
									onSelect={() => pick(option.value)}
								>
									<span className="min-w-0 flex-1 truncate">
										{option.label}
									</span>
									{option.hint && (
										<span className="truncate pl-3 font-mono text-[11px] text-muted-foreground">
											{option.hint}
										</span>
									)}
									<Check
										className={cn(
											"size-3.5 shrink-0",
											option.value === value ? "opacity-100" : "opacity-0",
										)}
									/>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}

export function FloatingDate({
	label,
	value,
	onChange,
	className,
	disabled,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	className?: string;
	disabled?: boolean;
}) {
	const [open, setOpen] = useState(false);
	const trigger = useRef<HTMLButtonElement>(null);
	const selected = value ? dateOfDay(value) : undefined;

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<div data-open={open} className={cn(box, className)}>
				<PopoverTrigger asChild>
					<button
						ref={trigger}
						type="button"
						disabled={disabled}
						className="h-14 w-full cursor-pointer truncate px-3.5 pt-5 pr-12 pb-1.5 text-left text-[14px] text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-60"
					>
						{value && formatDay(value)}
						<span className={cn("fl-label", (value || open) && "fl-up")}>
							{label}
						</span>
					</button>
				</PopoverTrigger>
				<div className="absolute inset-y-0 right-2 flex items-center">
					{value && !disabled ? (
						<Button
							type="button"
							variant="icon"
							size="icon-xs"
							aria-label={`Clear ${label.toLowerCase()}`}
							onClick={() => {
								onChange("");
								trigger.current?.focus();
							}}
						>
							<X />
						</Button>
					) : (
						<CalendarDays className="pointer-events-none mr-1.5 size-4 text-muted-foreground" />
					)}
				</div>
			</div>
			<PopoverContent className="w-auto min-w-0 p-0">
				<Calendar
					mode="single"
					required
					autoFocus
					selected={selected}
					defaultMonth={selected}
					onSelect={(day) => {
						onChange(dayOf(day));
						setOpen(false);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}
