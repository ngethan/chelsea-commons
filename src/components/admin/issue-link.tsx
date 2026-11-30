import type { Target } from "@/components/admin/list";
import { refreshPeople } from "@/components/admin/refresh";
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
import { toast } from "@/lib/toast";
import type { ContactQuery } from "@/server/lists";
import { trpc } from "@/trpc/client";
import type * as React from "react";
import { useState } from "react";

export function IssueLink({
	target,
	exclude,
	onDone,
	children,
}: {
	target: Target<ContactQuery>;
	exclude?: string[];
	onDone?: () => void;
	children: React.ReactElement;
}) {
	const utils = trpc.useUtils();
	const [open, setOpen] = useState(false);
	const posts = trpc.posts.list.useQuery(undefined, { enabled: open });
	const published = (posts.data ?? []).filter(
		(p) => p.status === "published" && !exclude?.includes(p.id),
	);

	const mint = trpc.links.createForContacts.useMutation({
		onSuccess: async (result, variables) => {
			const one =
				"ids" in variables.target && variables.target.ids.length === 1;
			await Promise.all([
				utils.posts.list.invalidate(),
				utils.posts.byId.invalidate({ id: variables.postId }),
				utils.links.byContact.invalidate(),
				refreshPeople(utils),
			]);
			if (one)
				toast.success(
					result.created ? "Link created." : "They already had one.",
				);
			else {
				const parts = [
					`${result.created} ${result.created === 1 ? "link" : "links"} minted`,
				];
				if (result.existing) parts.push(`${result.existing} already had one`);
				toast.success(`${parts.join(", ")}. Copy them from the post.`);
			}
			setOpen(false);
			onDone?.();
		},
	});

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			<PopoverContent align="end" className="w-[340px] p-0">
				<Command loop>
					<CommandInput placeholder="Which post" className="text-[13px]" />
					<CommandList className="max-h-[280px]">
						<CommandEmpty>
							{posts.isLoading
								? "Loading"
								: exclude && published.length === 0
									? "They have a link to everything."
									: "Nothing matches."}
						</CommandEmpty>
						<CommandGroup>
							{published.map((row) => (
								<CommandItem
									key={row.id}
									value={`${row.name} ${row.slug}`}
									disabled={mint.isPending}
									onSelect={() => mint.mutate({ postId: row.id, target })}
								>
									<span className="truncate">{row.name}</span>
									<span className="ml-auto shrink-0 pl-3 text-[11.5px] text-muted-foreground tabular-nums">
										{row.recipients} sent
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
