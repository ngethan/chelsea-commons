import {
	NO_CONTACT_FILTER,
	useContactFilters,
} from "@/components/admin/contact-filters";
import { FilterBar } from "@/components/admin/filter-bar";
import {
	type Column,
	ListHead,
	ListRow,
	ListSkeleton,
	type Target,
	paged,
	useColumns,
	usePagedList,
	useSettledSearch,
} from "@/components/admin/list";
import {
	Empty,
	ListTable,
	Mono,
	PageScroll,
	StatusText,
} from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { TableBody } from "@/components/ui/table";
import { toast } from "@/lib/toast";
import type { ContactQuery } from "@/server/lists";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { useMemo, useState } from "react";

type Row = inferRouterOutputs<AppRouter>["contacts"]["list"]["rows"][number];

const columnsFor = (
	marked: ReadonlySet<string>,
	markedLabel: string,
): Column<Row>[] => [
	{
		id: "person",
		head: "Person",
		skeleton: "person",
		cell: (row) => (
			<>
				<div className="truncate">{row.name || row.email || "Unnamed"}</div>
				{row.name && row.email && (
					<Mono className="block truncate">{row.email}</Mono>
				)}
			</>
		),
	},
	{
		id: "organization",
		head: "Organization",
		width: 180,
		className: "hidden md:table-cell",
		cellClassName: "text-[12.5px] text-muted-foreground",
		skeleton: "text",
		cell: (row) => row.organizationName ?? "",
	},
	{
		id: "status",
		head: "Status",
		width: 140,
		cellClassName: "text-[12.5px]",
		skeleton: "text",
		cell: (row) =>
			marked.has(row.id) ? (
				<span className="text-muted-foreground">{markedLabel}</span>
			) : (
				<StatusText status={row.status} />
			),
	},
];

export function RecipientsPicker({
	postId,
	postName,
	linkedContactIds,
	onClose,
}: {
	postId: string;
	postName: string;
	linkedContactIds: string[];
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const create = trpc.links.createForContacts.useMutation({
		onSuccess: async (result) => {
			await Promise.all([
				utils.posts.byId.invalidate({ id: postId }),
				utils.posts.list.invalidate(),
				refreshPeople(utils),
			]);
			toast.success(
				result.existing > 0
					? `${result.created} added, ${result.existing} already had one.`
					: `${result.created} added.`,
			);
			onClose();
		},
	});
	return (
		<ContactPicker
			title="Add recipients"
			description={postName}
			marked={linkedContactIds}
			markedLabel="has a link"
			pending={create.isPending}
			onAdd={(target) => create.mutate({ postId, target })}
			onClose={onClose}
		/>
	);
}

export function ContactPicker({
	title,
	description,
	marked,
	markedLabel,
	pending,
	onAdd,
	onClose,
}: {
	title: string;
	description: string;
	marked: string[];
	markedLabel: string;
	pending: boolean;
	onAdd: (target: Target<ContactQuery>) => void;
	onClose: () => void;
}) {
	const [q, setQ] = useState("");
	const [values, setValues] = useState(NO_CONTACT_FILTER);
	const [settledQ, typing] = useSettledSearch(q);
	const filter = { q: settledQ, ...values };
	const query = trpc.contacts.list.useInfiniteQuery(filter, paged);
	const list = usePagedList(query, filter, typing);
	const { rows, selection } = list;
	const organizations = trpc.contacts.organizations.useQuery({});
	const filters = useContactFilters(
		organizations.data ?? [],
		values,
		setValues,
	);
	const columns = useMemo(
		() => columnsFor(new Set(marked), markedLabel),
		[marked, markedLabel],
	);
	const cols = useColumns("recipients", columns);

	return (
		<Sheet open onOpenChange={(open) => !open && onClose()}>
			<SheetContent>
				<SheetHeader>
					<SheetTitle>{title}</SheetTitle>
					<SheetDescription>{description}</SheetDescription>
				</SheetHeader>

				<SheetBody className="flex flex-col p-0">
					<div className="flex flex-wrap items-center gap-2 border-b border-border px-8 py-3">
						<FilterBar q={q} onQ={setQ} filters={filters} />
					</div>
					<PageScroll onScroll={list.onScroll}>
						<ListTable>
							<ListHead
								columns={columns}
								cols={cols}
								selection={selection}
								selectLabel="Select everybody matching"
							/>
							<TableBody>
								{list.loading && <ListSkeleton columns={columns} tick />}
								{rows.map((row) => (
									<ListRow
										key={row.id}
										row={row}
										columns={columns}
										selection={selection}
										selectLabel={`Include ${row.name || row.email || "contact"}`}
										onClick={() => selection.toggle(row.id)}
									/>
								))}
							</TableBody>
						</ListTable>
						{!list.loading && rows.length === 0 && (
							<Empty>Nothing matches that.</Empty>
						)}
					</PageScroll>
				</SheetBody>

				<SheetFooter>
					{selection.count > 0 && (
						<Button variant="ghost" onClick={selection.clear}>
							Clear
						</Button>
					)}
					<Button
						disabled={selection.count === 0 || !selection.ready || pending}
						onClick={() => onAdd(selection.target())}
					>
						{pending
							? "Adding"
							: selection.count
								? `Add ${selection.count}`
								: "Add"}
					</Button>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
