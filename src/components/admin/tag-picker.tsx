import { Button } from "@/components/ui/button";
import {
	Command,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import { FieldButton } from "@/components/ui/floating-field";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/client";
import { Check, Plus, X } from "lucide-react";
import { useState } from "react";

export function TagPill({
	name,
	onRemove,
	className,
}: {
	name: string;
	onRemove?: () => void;
	className?: string;
}) {
	return (
		<span
			className={cn(
				"inline-flex h-6 shrink-0 items-center gap-0.5 rounded-full bg-secondary pl-2.5 text-[12px] text-foreground",
				onRemove ? "pr-0.5" : "pr-2.5",
				className,
			)}
		>
			<span className="truncate">{name}</span>
			{onRemove && (
				<Button
					variant="icon"
					size="icon-2xs"
					className="size-5"
					aria-label={`Remove ${name}`}
					onClick={(e) => {
						e.stopPropagation();
						onRemove();
					}}
				>
					<X className="size-3" />
				</Button>
			)}
		</span>
	);
}

const SHOWN = 3;

function TagList({
	enabled,
	onPick,
	has,
}: {
	enabled: boolean;
	onPick: (name: string) => void;
	has?: (name: string) => boolean;
}) {
	const utils = trpc.useUtils();
	const [text, setText] = useState("");
	const tags = trpc.tags.list.useQuery(undefined, { enabled });

	const create = trpc.tags.create.useMutation({
		onSuccess: async (row) => {
			await utils.tags.list.invalidate();
			setText("");
			onPick(row.name);
		},
	});

	const needle = text.trim().toLowerCase();
	const shown = (tags.data ?? []).filter(
		(t) => !needle || t.name.toLowerCase().includes(needle),
	);
	const exact = (tags.data ?? []).some((t) => t.name.toLowerCase() === needle);

	return (
		<Command shouldFilter={false} loop>
			<CommandInput
				value={text}
				onValueChange={setText}
				placeholder="Find or create a tag"
				className="text-[13px]"
			/>
			<CommandList className="max-h-[260px]">
				{tags.isLoading && (
					<div className="py-6 text-center text-[13px] text-muted-foreground">
						Loading
					</div>
				)}
				{!tags.isLoading && shown.length === 0 && !needle && (
					<div className="py-6 text-center text-[13px] text-muted-foreground">
						No tags yet. Type one.
					</div>
				)}
				<CommandGroup>
					{needle && !exact && (
						<CommandItem
							value={`create:${needle}`}
							disabled={create.isPending}
							onSelect={() => create.mutate({ name: text.trim() })}
						>
							<Plus />
							<span className="truncate">Create “{text.trim()}”</span>
						</CommandItem>
					)}
					{shown.map((t) => (
						<CommandItem
							key={t.id}
							value={`tag:${t.id}`}
							onSelect={() => onPick(t.name)}
						>
							<span className="min-w-0 flex-1 truncate">{t.name}</span>
							<span className="pl-3 text-[11.5px] text-muted-foreground tabular-nums">
								{t.count}
							</span>
							{has && (
								<Check
									className={cn(
										"size-3.5 shrink-0",
										has(t.name) ? "opacity-100" : "opacity-0",
									)}
								/>
							)}
						</CommandItem>
					))}
				</CommandGroup>
			</CommandList>
		</Command>
	);
}

export function TagPicker({
	label = "Tags",
	value,
	onChange,
	className,
}: {
	label?: string;
	value: string[];
	onChange: (tags: string[]) => void;
	className?: string;
}) {
	const [open, setOpen] = useState(false);

	const has = (name: string) =>
		value.some((v) => v.toLowerCase() === name.toLowerCase());
	const remove = (name: string) =>
		onChange(value.filter((v) => v.toLowerCase() !== name.toLowerCase()));
	const toggle = (name: string) =>
		has(name) ? remove(name) : onChange([...value, name]);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<FieldButton
					label={label}
					open={open}
					floated={open || value.length > 0}
					className={cn("flex items-center gap-1.5 overflow-hidden", className)}
				>
					{value.slice(0, SHOWN).map((name) => (
						<TagPill key={name} name={name} onRemove={() => remove(name)} />
					))}
					{value.length > SHOWN && (
						<span className="inline-flex h-6 shrink-0 items-center rounded-full bg-secondary px-2.5 text-[12px] text-muted-foreground tabular-nums">
							+{value.length - SHOWN}
						</span>
					)}
				</FieldButton>
			</PopoverTrigger>
			<PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
				<TagList enabled={open} has={has} onPick={toggle} />
			</PopoverContent>
		</Popover>
	);
}

export function TagChooser({
	onPick,
	children,
}: {
	onPick: (name: string) => void;
	children: React.ReactElement;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			<PopoverContent align="end" className="w-[300px] p-0">
				<TagList
					enabled={open}
					onPick={(name) => {
						setOpen(false);
						onPick(name);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}
