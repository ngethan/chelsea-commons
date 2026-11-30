import { ImportApplications } from "@/components/admin/application-import";
import {
	ApplicationSheet,
	type ReviewRow,
	STAGE_OPTIONS,
	StageText,
} from "@/components/admin/applications";
import {
	ContactDrawer,
	contactDrawerSearch,
} from "@/components/admin/contact-drawer";
import { FilterBar, csv } from "@/components/admin/filter-bar";
import {
	type Column,
	PagedList,
	paged,
	sortOf,
	useColumns,
	usePagedList,
	useSettledSearch,
} from "@/components/admin/list";
import { OrganizationName } from "@/components/admin/organization-logo";
import { PersonAvatar } from "@/components/admin/person-avatar";
import { Mono, Page, PageHead } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { useSearchState } from "@/components/admin/search-state";
import { sortControl } from "@/components/admin/sorting";
import { useNeighbours } from "@/components/admin/stepper";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	APPLICATION_STAGES,
	APPLICATION_STAGE_LABEL,
	isApplicationStage,
} from "@/lib/application";
import { EMPTY_FILTER } from "@/lib/campaign";
import { copyText } from "@/lib/clipboard";
import { formatMonthDay } from "@/lib/format";
import { APPLICATION_SORTS } from "@/lib/list-sorts";
import { toast } from "@/lib/toast";
import { trpc } from "@/trpc/client";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronDown, Copy, FileText, Mail, UserRound } from "lucide-react";
import { useMemo, useRef } from "react";
import { z } from "zod";

const searchSchema = z.object({
	program: z.string().optional(),
	cycle: z.string().optional(),
	all: z.boolean().optional(),
	stage: z.string().optional(),
	q: z.string().optional(),
	sort: z.string().optional(),
	application: z.string().optional(),
	...contactDrawerSearch,
	sheet: z.enum(["import"]).optional(),
});

const cycleKey = (c: { program: string; cycle: string }) =>
	`${c.program}\u0000${c.cycle}`;

export const Route = createFileRoute("/admin/applications")({
	head: () => ({ meta: [{ title: "Admin | Applications" }] }),
	validateSearch: searchSchema,
	component: Applications,
});

const ALL = "all";

const COLUMNS: Column<ReviewRow>[] = [
	{
		id: "person",
		head: "Person",
		skeleton: "person",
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
		id: "university",
		head: "University",
		width: 200,
		className: "hidden md:table-cell",
		cellClassName: "truncate text-muted-foreground",
		skeleton: "text",
		cell: (row) =>
			row.universityName || row.university ? (
				<OrganizationName
					id={row.universityId}
					kind="university"
					name={row.universityName}
					logo={{ url: row.universityLogo, style: row.universityLogoStyle }}
					text={row.university}
				/>
			) : null,
	},
	{
		id: "company",
		head: "Company",
		width: 180,
		className: "hidden md:table-cell",
		cellClassName: "truncate text-muted-foreground",
		skeleton: "text",
		cell: (row) =>
			row.organizationName || row.company ? (
				<OrganizationName
					id={row.organizationId}
					kind="company"
					name={row.organizationName}
					logo={{ url: row.organizationLogo, style: row.organizationLogoStyle }}
					text={row.company}
				/>
			) : null,
	},
	{
		id: "role",
		head: "Role",
		width: 180,
		className: "hidden md:table-cell",
		cellClassName: "truncate text-muted-foreground",
		skeleton: "text",
		cell: (row) => row.title ?? "—",
	},
	{
		id: "stage",
		head: "Stage",
		width: 120,
		skeleton: "text",
		cell: (row) => <StageText stage={row.stage} />,
	},
	{
		id: "submitted",
		head: "Submitted",
		width: 120,
		className: "hidden md:table-cell",
		cellClassName: "text-[12.5px] text-muted-foreground tabular-nums",
		skeleton: "date",
		sort: true,
		cell: (row) => formatMonthDay(row.submittedAt),
	},
	{
		id: "lastTouch",
		head: "Last touch",
		width: 144,
		className: "hidden md:table-cell",
		cellClassName: "text-[12.5px] text-muted-foreground tabular-nums",
		skeleton: "date",
		sort: true,
		cell: (row) => formatMonthDay(row.lastTouch),
	},
];

const ALL_COLUMNS: Column<ReviewRow>[] = [
	COLUMNS[0],
	{
		id: "cycle",
		head: "Cycle",
		width: 170,
		cellClassName: "truncate text-muted-foreground",
		skeleton: "text",
		cell: (row) => `${row.program}, ${row.cycle}`,
	},
	...COLUMNS.slice(1),
];

function Applications() {
	const search = Route.useSearch();
	const { set, drawer } = useSearchState(search);
	const goTo = useNavigate();
	const utils = trpc.useUtils();
	const sorting = sortControl(search.sort, (sort) => set({ sort }));
	const reading = drawer("application");
	const record = drawer("contact");
	const sheet = drawer("sheet");
	const all = search.all === true;
	const COLS = all ? ALL_COLUMNS : COLUMNS;
	const cols = useColumns(all ? "applications-all" : "applications", COLS);

	const cycles = trpc.applications.cycles.useQuery();
	const current =
		search.program && search.cycle
			? { program: search.program, cycle: search.cycle }
			: cycles.data?.[0];
	const q = search.q;
	const stages = useMemo(
		() => csv.parse(search.stage).filter(isApplicationStage),
		[search.stage],
	);
	const [settledQ, typing] = useSettledSearch(q);
	const filter = {
		...(all
			? {}
			: { program: current?.program ?? "", cycle: current?.cycle ?? "" }),
		q: settledQ,
		stages,
	};
	const input = { ...filter, sort: sortOf(sorting.sort, APPLICATION_SORTS) };
	const query = trpc.applications.review.useInfiniteQuery(input, {
		...paged,
		enabled: Boolean(current),
	});
	const list = usePagedList(query, filter, typing);
	const { rows, counts, selection } = list;

	const listedRow = rows.find((row) => row.id === reading.value);
	const alone = trpc.applications.reviewRow.useQuery(
		{ id: reading.value ?? "" },
		{ enabled: Boolean(reading.value) && !listedRow },
	);
	const kept = useRef<ReviewRow | null>(null);
	const openRow =
		listedRow ??
		alone.data ??
		(kept.current?.id === reading.value ? kept.current : null);
	kept.current = openRow;

	const setStages = trpc.applications.setStages.useMutation({
		onMutate: ({ target, stage }) => {
			const moving = (id: string) =>
				"ids" in target
					? target.ids.includes(id)
					: !target.except?.includes(id);
			const move = (row: ReviewRow) =>
				moving(row.id) ? { ...row, stage } : row;
			utils.applications.review.setInfiniteData(
				input,
				(old) =>
					old && {
						...old,
						pages: old.pages.map((page) => ({
							...page,
							rows: page.rows.map(move),
						})),
					},
			);
			if (reading.value)
				utils.applications.reviewRow.setData(
					{ id: reading.value },
					(old) => old && move(old),
				);
		},
		onSuccess: (result, { target }) => {
			void refreshPeople(utils);
			if (!("ids" in target) || target.ids.length > 1) {
				toast.success(`Moved ${result.changed}.`);
				selection.clear();
			}
		},
		onError: () => void refreshPeople(utils),
	});

	const createCampaign = trpc.campaigns.create.useMutation({
		onSuccess: (row) =>
			goTo({ to: "/admin/campaigns/$id", params: { id: row.id } }),
	});

	const warm = (row: ReviewRow) =>
		void utils.applications.byContact.prefetch({ contactId: row.contactId });

	const { prev, next } = useNeighbours(
		rows,
		(row) => row.id === reading.value,
		list.more,
	);

	const counted = APPLICATION_STAGES.map(
		(stage) => [stage, counts?.byStage[stage] ?? 0] as const,
	).filter(([, n]) => n > 0);

	return (
		<Page>
			<PageHead
				title="Applications"
				toolbar={
					<>
						<Select
							value={all ? ALL : current ? cycleKey(current) : ""}
							disabled={!cycles.data?.length}
							onValueChange={(key) => {
								const c = cycles.data?.find((c) => cycleKey(c) === key);
								if (key === ALL)
									set({
										all: true,
										program: undefined,
										cycle: undefined,
										application: undefined,
									});
								else if (c)
									set({
										all: undefined,
										program: c.program,
										cycle: c.cycle,
										application: undefined,
									});
							}}
						>
							<SelectTrigger aria-label="Cycle" className="w-auto text-[13px]">
								<SelectValue placeholder="No cycles" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value={ALL}>All</SelectItem>
								{cycles.data?.map((c) => (
									<SelectItem key={cycleKey(c)} value={cycleKey(c)}>
										{c.program}, {c.cycle}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FilterBar
							q={q ?? ""}
							onQ={(value) => set({ q: value || undefined })}
							filters={[
								{
									key: "stage",
									label: "Stage",
									value: stages,
									onChange: (values) => set({ stage: csv.format(values) }),
									options: STAGE_OPTIONS,
								},
							]}
						/>
					</>
				}
				actions={
					<>
						<Button variant="outline" onClick={() => sheet.open("import")}>
							Import
						</Button>
						<Button
							variant="outline"
							disabled={!current || createCampaign.isPending}
							onClick={() =>
								createCampaign.mutate({
									filter: {
										...EMPTY_FILTER,
										programs: all
											? [...new Set(cycles.data?.map((c) => c.program))]
											: [current?.program ?? ""],
										cycles: all
											? [...new Set(cycles.data?.map((c) => c.cycle))]
											: [current?.cycle ?? ""],
										stages,
									},
								})
							}
						>
							<Mail />
							Email
						</Button>
					</>
				}
			/>

			<PagedList
				list={{ ...list, loading: cycles.isLoading || list.loading }}
				columns={COLS}
				cols={cols}
				sorting={sorting}
				noun="applications"
				empty={
					!current
						? "Nothing yet."
						: q || stages.length
							? "Nothing matches that."
							: "Nobody yet."
				}
				rowLabel={(row) => row.name || row.email || "applicant"}
				lit={(row) => row.id === reading.value}
				onOpen={(row) => reading.open(row.id)}
				onWarm={warm}
				rowActions={(row) => [
					{
						label: "Open",
						icon: FileText,
						onSelect: () => reading.open(row.id),
					},
					{
						label: "Open record",
						icon: UserRound,
						onSelect: () => record.open(row.contactId),
					},
					{
						label: "Copy email",
						icon: Copy,
						disabled: !row.email,
						onSelect: () => row.email && copyText(row.email, "Email copied."),
					},
				]}
				bulk={
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button size="sm" disabled={setStages.isPending}>
								Set stage
								<ChevronDown />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{APPLICATION_STAGES.map((stage) => (
								<DropdownMenuItem
									key={stage}
									onSelect={() =>
										setStages.mutate({ target: selection.target(), stage })
									}
								>
									{APPLICATION_STAGE_LABEL[stage]}
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				}
				foot={counted.map(([stage, n]) => (
					<span key={stage}>
						{n} {APPLICATION_STAGE_LABEL[stage].toLowerCase()}
					</span>
				))}
			/>

			{openRow && !record.value && (
				<ApplicationSheet
					row={openRow}
					prev={prev}
					next={next}
					onGo={(row) => reading.open(row.id)}
					onRecord={() => record.open(openRow.contactId)}
					onStage={(stage) =>
						setStages.mutate({ target: { ids: [openRow.id] }, stage })
					}
					onClose={reading.close}
				/>
			)}
			{record.value && (
				<ContactDrawer id={record.value} onClose={record.close} />
			)}
			{sheet.value === "import" && <ImportApplications onClose={sheet.close} />}
		</Page>
	);
}
