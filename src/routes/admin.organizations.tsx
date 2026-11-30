import { FilterBar } from "@/components/admin/filter-bar";
import {
	type Column,
	PagedList,
	paged,
	sortOf,
	useColumns,
	usePagedList,
	useSettledSearch,
} from "@/components/admin/list";
import { OrganizationLogo } from "@/components/admin/organization-logo";
import { TidyOrganizations } from "@/components/admin/organization-tidy";
import { Mono, Page, PageHead } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { useSearchState } from "@/components/admin/search-state";
import { sortControl } from "@/components/admin/sorting";
import { useUnsavedGuard } from "@/components/admin/unsaved-guard";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingInput,
	FloatingTextarea,
} from "@/components/ui/floating-field";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { copyText } from "@/lib/clipboard";
import { ORGANIZATION_SORTS } from "@/lib/list-sorts";
import {
	ORGANIZATION_KINDS,
	ORGANIZATION_KIND_LABEL,
	type OrganizationKind,
} from "@/lib/organization-kind";
import { isAdmin } from "@/lib/roles";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import {
	Outlet,
	createFileRoute,
	redirect,
	useMatches,
	useNavigate,
	useRouteContext,
} from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { Building2, Copy, Link as LinkIcon, Trash2 } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

export const Route = createFileRoute("/admin/organizations")({
	head: () => ({ meta: [{ title: "Admin | Organizations" }] }),
	validateSearch: z.object({
		org: z.string().optional(),
		sheet: z.enum(["new", "tidy"]).optional(),
		kind: z.enum(ORGANIZATION_KINDS).optional(),
		q: z.string().optional(),
		sort: z.string().optional(),
	}),
	beforeLoad: ({ search }) => {
		if (search.org)
			throw redirect({
				to: "/admin/organizations/$id",
				params: { id: search.org },
				search: { kind: search.kind },
			});
	},
	component: Organizations,
});

type Row =
	inferRouterOutputs<AppRouter>["organizations"]["list"]["rows"][number];

const COLUMNS: Column<Row>[] = [
	{
		id: "name",
		head: "Name",
		skeleton: "text",
		cellClassName: "font-medium",
		cell: (row) => (
			<span className="flex min-w-0 items-center gap-2">
				<OrganizationLogo
					logoUrl={row.logoUrl}
					logoStyle={row.logoStyle}
					kind={row.kind}
				/>
				<span className="truncate">{row.name}</span>
			</span>
		),
	},
	{
		id: "domain",
		head: "Domain",
		width: 260,
		skeleton: "mono",
		cell: (row) => (
			<Mono className="truncate text-[12.5px]">{row.domain ?? "—"}</Mono>
		),
	},
	{
		id: "people",
		head: "People",
		width: 110,
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "number",
		sort: true,
		cell: (row) => row.contacts,
	},
	{
		id: "current",
		head: "Current",
		width: 110,
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "number",
		sort: true,
		cell: (row) => row.current,
	},
];

const REMOVE_DESCRIPTION =
	"Everybody filed here stays on the list, they just stop being filed anywhere.";

function Organizations() {
	const isDetail = useMatches().some((match) =>
		match.routeId.startsWith("/admin/organizations/$"),
	);
	if (isDetail) return <Outlet />;
	return <OrganizationList />;
}

function OrganizationList() {
	const search = Route.useSearch();
	const navigate = useNavigate();
	const { set, drawer } = useSearchState(search);
	const q = search.q;
	const sheet = drawer("sheet");
	const cols = useColumns("organizations", COLUMNS);
	const sorting = sortControl(
		search.sort,
		(sort) => set({ sort }),
		"people:desc",
	);
	const utils = trpc.useUtils();
	const kind: OrganizationKind = search.kind ?? "company";
	const { user } = useRouteContext({ from: "/admin" });
	const [removing, setRemoving] = useState<string | null>(null);
	const [removingMany, setRemovingMany] = useState(false);

	const [settledQ, typing] = useSettledSearch(q);
	const filter = { kind, q: settledQ };
	const query = trpc.organizations.list.useInfiniteQuery(
		{ ...filter, sort: sortOf(sorting.sort, ORGANIZATION_SORTS) },
		paged,
	);
	const list = usePagedList(query, filter, typing);
	const { selection } = list;

	const openRecord = (id: string) =>
		navigate({
			to: "/admin/organizations/$id",
			params: { id },
			search: { kind: search.kind, q: search.q, sort: search.sort },
		});

	const removeMany = trpc.organizations.removeMany.useMutation({
		onSuccess: async (result) => {
			await refreshPeople(utils);
			selection.clear();
			toast.success(
				`Deleted ${result.deleted}. The people are still on the list.`,
			);
		},
	});

	const remove = trpc.organizations.remove.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Deleted. The people are still on the list.");
		},
	});

	const count = selection.count;

	return (
		<Page>
			<PageHead
				title="Organizations"
				toolbar={
					<>
						<Select
							value={kind}
							onValueChange={(next: OrganizationKind) =>
								set({ kind: next === "company" ? undefined : next })
							}
						>
							<SelectTrigger aria-label="Kind" className="w-auto text-[13px]">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{ORGANIZATION_KINDS.map((value) => (
									<SelectItem key={value} value={value}>
										{ORGANIZATION_KIND_LABEL[value]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FilterBar
							q={q ?? ""}
							onQ={(value) => set({ q: value || undefined })}
						/>
					</>
				}
				actions={
					<>
						{isAdmin(user?.role) && (
							<Button variant="outline" onClick={() => sheet.open("tidy")}>
								Tidy
							</Button>
						)}
						<Button onClick={() => sheet.open("new")}>Add</Button>
					</>
				}
			/>

			<PagedList
				list={list}
				columns={COLUMNS}
				cols={cols}
				sorting={sorting}
				noun="organizations"
				empty={q ? "Nothing matches that." : "None yet."}
				selectAllLabel="Select everything matching"
				skeletonRows={6}
				rowLabel={(row) => row.name}
				onOpen={(row) => openRecord(row.id)}
				rowActions={(row) => [
					{
						label: "Open",
						icon: Building2,
						onSelect: () => openRecord(row.id),
					},
					{
						label: "Copy domain",
						icon: Copy,
						disabled: !row.domain,
						onSelect: () =>
							row.domain && copyText(row.domain, "Domain copied."),
					},
					{
						label: "Copy link to record",
						icon: LinkIcon,
						onSelect: () =>
							copyText(
								`${window.location.origin}/admin/organizations/${row.id}`,
								"Link copied.",
							),
					},
					"separator",
					{
						label: "Delete",
						icon: Trash2,
						onSelect: () => setRemoving(row.id),
					},
				]}
				bulk={
					<Button
						size="sm"
						variant="outline"
						disabled={removeMany.isPending}
						onClick={() => setRemovingMany(true)}
					>
						<Trash2 />
						Delete
					</Button>
				}
			/>

			<ConfirmDialog
				open={removingMany}
				onOpenChange={setRemovingMany}
				title={`Delete ${count} ${count === 1 ? "organization" : "organizations"}?`}
				description={REMOVE_DESCRIPTION}
				action="Delete"
				onConfirm={() => {
					setRemovingMany(false);
					if (count) removeMany.mutate({ target: selection.target() });
				}}
			/>

			<ConfirmDialog
				open={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
				title="Delete this organization?"
				description={REMOVE_DESCRIPTION}
				action="Delete"
				onConfirm={() => {
					if (removing) remove.mutate({ id: removing });
					setRemoving(null);
				}}
			/>

			{sheet.value === "new" && (
				<NewOrganization kind={kind} onClose={sheet.close} />
			)}
			{sheet.value === "tidy" && (
				<TidyOrganizations kind={kind} onClose={sheet.close} />
			)}
		</Page>
	);
}

function NewOrganization({
	kind,
	onClose,
}: {
	kind: OrganizationKind;
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const [name, setName] = useState("");
	const [domain, setDomain] = useState("");
	const [notes, setNotes] = useState("");
	const guard = useUnsavedGuard(Boolean(name || domain || notes), onClose);

	const create = trpc.organizations.create.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Added.");
			onClose();
		},
	});

	return (
		<Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
			<SheetContent className="max-w-[520px]" aria-describedby={undefined}>
				<SheetHeader>
					<SheetTitle>
						{kind === "university" ? "Add a university" : "Add an organization"}
					</SheetTitle>
				</SheetHeader>
				<form
					className="flex min-h-0 flex-1 flex-col"
					onSubmit={(e) => {
						e.preventDefault();
						if (name.trim() && !create.isPending)
							create.mutate({
								name,
								kind,
								domain: domain || null,
								notes: notes || null,
							});
					}}
				>
					<SheetBody className="flex flex-col gap-4">
						<FloatingInput
							label="Name"
							value={name}
							onChange={(e) => setName(e.target.value)}
							autoFocus
						/>
						<FloatingInput
							label="Domain"
							value={domain}
							onChange={(e) => setDomain(e.target.value)}
						/>
						<FloatingTextarea
							label="Notes"
							value={notes}
							onChange={(e) => setNotes(e.target.value)}
						/>
					</SheetBody>
					<SheetFooter>
						<Button type="submit" disabled={create.isPending || !name.trim()}>
							{create.isPending ? "Adding" : "Add"}
						</Button>
					</SheetFooter>
				</form>
				{guard.dialog}
			</SheetContent>
		</Sheet>
	);
}
