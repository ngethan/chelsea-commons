import type { Target } from "@/components/admin/list";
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
import { formatDay } from "@/lib/format";
import { toast } from "@/lib/toast";
import type { ContactQuery } from "@/server/lists";
import { trpc } from "@/trpc/client";
import type * as React from "react";
import { useState } from "react";

export const addedToast = (r: { added: number; already: number }) =>
	toast.success(
		r.already > 0
			? `${r.added} added, ${r.already} already on the list.`
			: `${r.added} added.`,
	);

export function AddToEvent({
	target,
	onDone,
	children,
}: {
	target: Target<ContactQuery>;
	onDone?: () => void;
	children: React.ReactElement;
}) {
	const utils = trpc.useUtils();
	const [open, setOpen] = useState(false);
	const events = trpc.events.list.useQuery(undefined, { enabled: open });

	const add = trpc.events.addGuests.useMutation({
		onSuccess: async (result, { eventId }) => {
			await Promise.all([
				utils.events.list.invalidate(),
				utils.events.byId.invalidate({ id: eventId }),
			]);
			addedToast(result);
			setOpen(false);
			onDone?.();
		},
	});

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			<PopoverContent align="end" className="w-[340px] p-0">
				<Command loop>
					<CommandInput placeholder="Which event" className="text-[13px]" />
					<CommandList className="max-h-[280px]">
						<CommandEmpty>
							{events.isLoading ? "Loading" : "Nothing matches."}
						</CommandEmpty>
						<CommandGroup>
							{(events.data ?? []).map((row) => (
								<CommandItem
									key={row.id}
									value={`${row.name} ${row.id}`}
									disabled={add.isPending}
									onSelect={() => add.mutate({ eventId: row.id, target })}
								>
									<span className="truncate">{row.name}</span>
									<span className="ml-auto shrink-0 pl-3 text-[11.5px] text-muted-foreground tabular-nums">
										{row.date && formatDay(row.date)}
									</span>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
