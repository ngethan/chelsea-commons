import {
	ContactDrawer,
	contactDrawerSearch,
} from "@/components/admin/contact-drawer";
import { FilterBar } from "@/components/admin/filter-bar";
import {
	type Column,
	ListHead,
	ListRow,
	ListSkeleton,
	sortersOf,
	useColumns,
} from "@/components/admin/list";
import { OrganizationLogo } from "@/components/admin/organization-logo";
import { PersonAvatar } from "@/components/admin/person-avatar";
import {
	Empty,
	FilterTabs,
	H2,
	ListTable,
	Mono,
	Page,
	PageHead,
	PageScroll,
	StatusText,
	TableFoot,
	Tinted,
} from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { useSearchState } from "@/components/admin/search-state";
import { sortControl, sortRows } from "@/components/admin/sorting";
import { useNeighbours } from "@/components/admin/stepper";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingInput,
	FloatingTextarea,
} from "@/components/ui/floating-field";
import { Skeleton } from "@/components/ui/skeleton";
import { TableBody } from "@/components/ui/table";
import { useRecordDraft } from "@/hooks/use-record-draft";
import { type ExperiencePhase, formatRange } from "@/lib/experience";
import { kindParam } from "@/lib/organization-kind";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { Trash2 } from "lucide-react";
import { useMemo } from "react";
import { z } from "zod";

export const Route = createFileRoute("/admin/organizations/$id")({
	head: () => ({ meta: [{ title: "Admin | Organization" }] }),
	validateSearch: z.object({
		...contactDrawerSearch,
		find: z.string().optional(),
		order: z.string().optional(),
		show: z.enum(["current"]).optional(),
	}),
	component: OrganizationPage,
});

type Member =
	inferRouterOutputs<AppRouter>["organizations"]["byId"]["members"][number];

const STANDING = {
	incoming: { label: "Incoming", tone: "primary" },
	current: { label: "Current", tone: "success" },
	past: { label: "Past", tone: "neutral" },
} as const satisfies Record<ExperiencePhase, unknown>;

const PHASES = Object.keys(STANDING);

const peopleIn = (rows: Member[]) => new Set(rows.map((m) => m.contactId)).size;

const COLUMNS: Column<Member>[] = [
	{
		id: "person",
		head: "Person",
		skeleton: "person",
		sort: (row) => (row.name || row.email || "").toLowerCase(),
		cell: (row) => (
			<div className="flex items-center gap-2.5">
				<PersonAvatar person={{ ...row, id: row.contactId }} size="md" />
				<div className="min-w-0">
					<div className="truncate font-medium">
						{row.name || row.email || "Unnamed"}
					</div>
					{row.name && row.email && (
						<Mono className="mt-0.5 block truncate text-[12px] text-muted-foreground">
							{row.email}
						</Mono>
					)}
				</div>
			</div>
		),
	},
	{
		id: "title",
		head: "Title",
		sort: (row) => row.title?.toLowerCase() ?? null,
		width: 220,
		className: "hidden md:table-cell",
		cellClassName: "truncate text-muted-foreground",
		skeleton: "text",
		cell: (row) => row.title ?? "—",
	},
	{
		id: "when",
		head: "When",
		width: 190,
		cellClassName: "text-[12.5px] text-muted-foreground tabular-nums",
		skeleton: "date",
		sort: (row) => row.startOn ?? row.endOn,
		cell: (row) => formatRange(row.startOn, row.endOn) || "—",
	},
	{
		id: "standing",
		head: "Here",
		sort: (row) => PHASES.indexOf(row.phase),
		width: 120,
		skeleton: "text",
		cell: (row) => (
			<Tinted tone={STANDING[row.phase].tone}>
				{STANDING[row.phase].label}
			</Tinted>
		),
	},
	{
		id: "status",
		head: "Status",
		width: 160,
		className: "hidden md:table-cell",
		skeleton: "text",
		cell: (row) => <StatusText status={row.status} />,
	},
];

type Draft = { name: string; domain: string; notes: string };

function OrganizationPage() {
	const { id } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const { set, drawer } = useSearchState(search);
	const contact = drawer("contact", { history: true });
	const sorting = sortControl(search.order, (order) => set({ order }));
	const cols = useColumns("organization-people", COLUMNS);
	const utils = trpc.useUtils();
	const detail = trpc.organizations.byId.useQuery({ id });
	const row = detail.data?.organization;
	const members = detail.data?.members ?? [];

	const { draft, setDraft, dirty, saved } = useRecordDraft<Draft>(
		row && { name: row.name, domain: row.domain ?? "", notes: row.notes ?? "" },
	);

	const find = search.find;
	const current = useMemo(
		() => members.filter((m) => m.phase === "current"),
		[members],
	);
	const shown = search.show === "current" ? current : members;
	const filtered = useMemo(() => {
		const needle = (find ?? "").trim().toLowerCase();
		if (!needle) return shown;
		return shown.filter((m) =>
			[m.name, m.email, m.title].some((f) => f?.toLowerCase().includes(needle)),
		);
	}, [shown, find]);
	const sorted = useMemo(
		() => sortRows(filtered, sorting.sort, sortersOf(COLUMNS)),
		[filtered, sorting.sort],
	);
	const people = useMemo(
		() => [...new Set(sorted.map((m) => m.contactId))],
		[sorted],
	);
	const neighbours = useNeighbours(people, (p) => p === contact.value);

	const save = trpc.organizations.update.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Saved.");
		},
	});

	const list = {
		to: "/admin/organizations" as const,
		search: {
			kind: row && kindParam(row.kind),
			q: search.q,
			sort: search.sort,
		},
	};
	const remove = trpc.organizations.remove.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Deleted. The people are still on the list.");
			navigate(list);
		},
	});

	return (
		<Page>
			<PageHead
				loading={!row}
				title={row?.name ?? ""}
				leading={
					row ? (
						<OrganizationLogo
							logoUrl={row.logoUrl}
							logoStyle={row.logoStyle}
							kind={row.kind}
							size="xl"
						/>
					) : (
						<Skeleton className="size-14 shrink-0 rounded-[4px]" />
					)
				}
				crumbs={[
					{
						label: "Organizations",
						...list,
					},
					{ label: row?.domain ?? row?.name ?? "" },
				]}
				meta={
					row && (
						<span className="flex items-center gap-2">
							<span>
								{row.kind === "university" ? "University" : "Company"}
							</span>
							{row.domain && (
								<>
									<span className="text-muted-foreground/50">·</span>
									<Mono className="text-[13px]">{row.domain}</Mono>
								</>
							)}
						</span>
					)
				}
				actions={
					row && (
						<>
							<ConfirmButton
								title="Delete this organization?"
								description="Everybody filed here stays on the list, they just stop being filed anywhere."
								action="Delete"
								onConfirm={() => remove.mutate({ id })}
							>
								<Button variant="outline">
									<Trash2 />
									Delete
								</Button>
							</ConfirmButton>
							<Button
								disabled={save.isPending || !dirty}
								onClick={() => {
									if (!draft) return;
									const sent = draft;
									save.mutate(
										{
											id,
											name: sent.name,
											domain: sent.domain || null,
											notes: sent.notes || null,
										},
										{ onSuccess: () => saved(sent) },
									);
								}}
							>
								{save.isPending ? "Saving" : "Save"}
							</Button>
						</>
					)
				}
				toolbar={
					<>
						<FilterTabs
							value={search.show ?? "all"}
							onChange={(value) =>
								set({ show: value === "current" ? "current" : undefined })
							}
							options={[
								{
									value: "all",
									label: "People",
									count: peopleIn(members),
								},
								{
									value: "current",
									label: "Current people",
									count: peopleIn(current),
								},
							]}
						/>
						<FilterBar
							q={find ?? ""}
							onQ={(value) => set({ find: value || undefined })}
						/>
					</>
				}
			/>

			<PageScroll>
				{draft && (
					<section className="border-b border-border px-4 py-8 md:px-8">
						<H2>Details</H2>
						<div className="grid max-w-[720px] grid-cols-2 gap-4">
							<FloatingInput
								label="Name"
								value={draft.name}
								onChange={(e) => setDraft({ ...draft, name: e.target.value })}
							/>
							<FloatingInput
								label="Domain"
								value={draft.domain}
								onChange={(e) => setDraft({ ...draft, domain: e.target.value })}
							/>
							<FloatingTextarea
								label="Notes"
								className="col-span-2"
								value={draft.notes}
								onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
							/>
						</div>
					</section>
				)}
				<ListTable>
					<ListHead columns={COLUMNS} cols={cols} sorting={sorting} />
					<TableBody>
						{detail.isLoading && <ListSkeleton columns={COLUMNS} rows={6} />}
						{sorted.map((member) => (
							<ListRow
								key={member.id}
								row={member}
								columns={COLUMNS}
								lit={member.contactId === contact.value}
								onClick={() => contact.open(member.contactId)}
							/>
						))}
					</TableBody>
				</ListTable>
				{!detail.isLoading && filtered.length === 0 && (
					<Empty>{find ? "Nothing matches that." : "Nobody yet."}</Empty>
				)}
			</PageScroll>

			<TableFoot shown={people.length} total={peopleIn(shown)} noun="people" />

			{contact.value && (
				<ContactDrawer
					id={contact.value}
					onClose={contact.close}
					steps={{
						prev: neighbours.prev,
						next: neighbours.next,
						onGo: contact.open,
					}}
				/>
			)}
		</Page>
	);
}
