import { PersonAvatar } from "@/components/admin/person-avatar";
import {
	Command,
	CommandEmpty,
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
import { Check } from "lucide-react";
import { useMemo, useState } from "react";

export type Poc = {
	id: string;
	name: string;
	email: string;
	image: string | null;
};

export function usePocs() {
	const users = trpc.access.users.useQuery(undefined, { staleTime: 300_000 });
	const byId = useMemo(
		() => new Map((users.data ?? []).map((u) => [u.id, u])),
		[users.data],
	);
	return {
		users: users.data ?? [],
		loading: users.isLoading,
		resolve: (value: string): Poc | null => byId.get(value) ?? null,
		label: (value: string) => byId.get(value)?.name ?? value,
	};
}

export function PocAvatar({
	poc,
	className,
}: {
	poc: Poc;
	className?: string;
}) {
	return <PersonAvatar person={poc} size="xs" className={className} />;
}

export function PocList({ values }: { values: string[] }) {
	const { resolve } = usePocs();
	if (values.length === 0)
		return <span className="text-[12.5px] text-muted-foreground">—</span>;
	return (
		<div className="flex flex-wrap items-center gap-1">
			{values.map((value) => {
				const poc = resolve(value);
				return poc ? (
					<span
						key={value}
						className="inline-flex items-center gap-1.5 text-[12.5px]"
						title={poc.email}
					>
						<PocAvatar poc={poc} />
						{poc.name}
					</span>
				) : (
					<span
						key={value}
						className="text-[12.5px] text-muted-foreground"
						title="Not on the roster yet"
					>
						{value}
					</span>
				);
			})}
		</div>
	);
}

const FACES = 4;

export function PocStack({ values }: { values: string[] }) {
	const { resolve } = usePocs();
	const people = values.map((v) => ({ value: v, poc: resolve(v) }));
	const faces = people.filter((p) => p.poc).slice(0, FACES);
	const more = people.filter((p) => p.poc).length - faces.length;
	return (
		<div className="flex min-w-0 items-center gap-2.5">
			{faces.length > 0 && (
				<div className="flex shrink-0 items-center gap-1">
					{faces.map(({ value, poc }) =>
						poc ? <PocAvatar key={value} poc={poc} className="size-5" /> : null,
					)}
					{more > 0 && (
						<span className="flex size-5 items-center justify-center rounded-full bg-avatar text-[9px] text-muted-foreground tabular-nums">
							+{more}
						</span>
					)}
				</div>
			)}
			<span className="truncate text-[14px]">
				{people.map(({ value, poc }, i) => (
					<span key={value} className={poc ? "" : "text-muted-foreground"}>
						{i > 0 && <span className="text-muted-foreground">, </span>}
						{poc?.name ?? value}
					</span>
				))}
			</span>
		</div>
	);
}

export function PocPicker({
	label = "POCs",
	value,
	onChange,
	className,
}: {
	label?: string;
	value: string[];
	onChange: (values: string[]) => void;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const { users, loading } = usePocs();

	const has = (id: string) => value.includes(id);
	const toggle = (id: string) =>
		onChange(has(id) ? value.filter((v) => v !== id) : [...value, id]);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<FieldButton
					label={label}
					open={open}
					floated={open || value.length > 0}
					className={cn("flex items-center", className)}
				>
					<PocStack values={value} />
				</FieldButton>
			</PopoverTrigger>
			<PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
				<Command loop>
					<CommandInput placeholder="Search people" className="text-[13px]" />
					<CommandList className="max-h-[260px]">
						<CommandEmpty>
							{loading ? "Loading" : "Nobody matches."}
						</CommandEmpty>
						<CommandGroup>
							{users.map((u) => (
								<CommandItem
									key={u.id}
									value={`${u.name} ${u.email}`}
									onSelect={() => toggle(u.id)}
								>
									<PocAvatar poc={u} />
									<span className="truncate">{u.name}</span>
									{has(u.id) && (
										<Check className="ml-auto size-3.5 shrink-0 text-foreground" />
									)}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
