import { AddToEvent } from "@/components/admin/add-to-event";
import { ImportApplications } from "@/components/admin/application-import";
import {
	ContactDrawer,
	type ListedContact,
	contactDrawerSearch,
} from "@/components/admin/contact-drawer";
import {
	ContactFields,
	type Draft,
	EMPTY_DRAFT,
	phoneError,
	same,
	toInput,
} from "@/components/admin/contact-fields";
import {
	type ContactFilterValues,
	useContactFilters,
} from "@/components/admin/contact-filters";
import { DuplicatesSheet } from "@/components/admin/duplicates-sheet";
import { FilterBar, csv } from "@/components/admin/filter-bar";
import { IssueLink } from "@/components/admin/issue-link";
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
import { PocList } from "@/components/admin/pocs";
import {
	Mono,
	Page,
	PageHead,
	StatusText,
} from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { useSearchState } from "@/components/admin/search-state";
import { sortControl } from "@/components/admin/sorting";
import { useNeighbours } from "@/components/admin/stepper";
import { TagChooser, TagPill } from "@/components/admin/tag-picker";
import { TwinsNotice } from "@/components/admin/twins-notice";
import { useUnsavedGuard } from "@/components/admin/unsaved-guard";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingCombobox,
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
import { formatMonthDay } from "@/lib/format";
import {
	LINKEDIN_OUTCOMES,
	type LinkedInOutcome,
} from "@/lib/linkedin-profile";
import { CONTACT_SORTS } from "@/lib/list-sorts";
import { SEGMENTS, type Segment } from "@/lib/segment";
import { toast } from "@/lib/toast";
import { trpc } from "@/trpc/client";
import { createFileRoute } from "@tanstack/react-router";
import {
	CalendarDays,
	Copy,
	FileText,
	Link as LinkIcon,
	Tag,
	Trash2,
	TriangleAlert,
	UserRound,
} from "lucide-react";
import { useState } from "react";
import { z } from "zod";

const VIEWS = [...SEGMENTS, "all"] as const;
type View = (typeof VIEWS)[number];

const VIEW_LABEL: Record<View, string> = {
	network: "Network",
	student: "Students",
	all: "All",
};

const searchSchema = z.object({
	...contactDrawerSearch,
	segment: z.enum(VIEWS).optional(),
	sheet: z.enum(["new", "import"]).optional(),
	q: z.string().optional(),
	status: z.string().optional(),
	poc: z.string().optional(),
	tag: z.string().optional(),
	org: z.string().optional(),
	linkedin: z.string().optional(),
	sort: z.string().optional(),
});

export const Route = createFileRoute("/admin/contacts")({
	head: () => ({ meta: [{ title: "Admin | Contacts" }] }),
	validateSearch: searchSchema,
	component: Contacts,
});

type Row = ListedContact;

const COLUMNS: Column<Row>[] = [
	{
		id: "person",
		head: "Person",
		skeleton: "person",
		cell: (row) => (
			<div className="flex items-center gap-2.5">
				<PersonAvatar person={row} size="md" />
				<div className="min-w-0">
					<div className="truncate font-medium">
						{row.name || row.email || "Unnamed"}
					</div>
					{(row.title || (row.name && row.email)) && (
						<div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-muted-foreground">
							{row.title && <span>{row.title}</span>}
							{row.title && row.name && row.email && (
								<span className="text-muted-foreground/50">·</span>
							)}
							{row.name && row.email && (
								<Mono className="text-[12px]">{row.email}</Mono>
							)}
						</div>
					)}
				</div>
			</div>
		),
	},
	{
		id: "organization",
		head: "Organization",
		width: 220,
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
		id: "status",
		head: "Status",
		width: 160,
		skeleton: "text",
		cell: (row) => <StatusText status={row.status} />,
	},
	{
		id: "pocs",
		head: "POCs",
		width: 160,
		className: "hidden md:table-cell",
		skeleton: "faces",
		cell: (row) => <PocList values={row.pocs} />,
	},
	{
		id: "tags",
		head: "Tags",
		width: 240,
		className: "hidden md:table-cell",
		skeleton: "pills",
		cell: (row) =>
			row.tags.length ? (
				<div className="flex flex-wrap gap-1">
					{row.tags.map((t) => (
						<TagPill key={t} name={t} />
					))}
				</div>
			) : (
				<span className="text-[12.5px] text-muted-foreground">—</span>
			),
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

function Contacts() {
	const search = Route.useSearch();
	const { set, drawer } = useSearchState(search);
	const q = search.q;
	const view: View = search.segment ?? "all";
	const values: ContactFilterValues = {
		statuses: csv.parse(search.status),
		pocs: csv.parse(search.poc),
		tags: csv.parse(search.tag),
		orgs: csv.parse(search.org),
		linkedin: csv
			.parse(search.linkedin)
			.filter((v): v is LinkedInOutcome =>
				(LINKEDIN_OUTCOMES as readonly string[]).includes(v),
			),
	};
	const utils = trpc.useUtils();
	const contact = drawer("contact");
	const sheet = drawer("sheet");
	const sorting = sortControl(search.sort, (sort) => set({ sort }));
	const cols = useColumns("contacts", COLUMNS);
	const [removing, setRemoving] = useState<string | null>(null);
	const [resolving, setResolving] = useState(false);

	const [settledQ, typing] = useSettledSearch(q);
	const filter = {
		segment: view === "all" ? undefined : view,
		q: settledQ,
		...values,
	};
	const query = trpc.contacts.list.useInfiniteQuery(
		{ ...filter, sort: sortOf(sorting.sort, CONTACT_SORTS) },
		paged,
	);
	const list = usePagedList(query, filter, typing);
	const { rows, selection } = list;
	const duplicates = trpc.contacts.duplicates.useQuery();
	const organizations = trpc.contacts.organizations.useQuery({
		segment: filter.segment,
	});
	const filters = useContactFilters(organizations.data ?? [], values, (next) =>
		set({
			status: csv.format(next.statuses),
			poc: csv.format(next.pocs),
			tag: csv.format(next.tags),
			org: csv.format(next.orgs),
			linkedin: csv.format(next.linkedin),
		}),
	);
	const neighbours = useNeighbours(
		rows,
		(row) => row.id === contact.value,
		list.more,
	);

	const addTag = trpc.contacts.addTag.useMutation({
		onSuccess: async (result) => {
			await Promise.all([refreshPeople(utils), utils.tags.list.invalidate()]);
			toast.success(
				result.tagged === 0
					? `Everybody already had “${result.tag}”.`
					: `Tagged ${result.tagged} with “${result.tag}”.`,
			);
			selection.clear();
		},
	});

	const remove = trpc.contacts.remove.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Deleted.");
		},
	});

	function warm(id: string) {
		void utils.contacts.byId.prefetch({ id });
		void utils.interactions.byContact.prefetch({ contactId: id });
		void utils.links.byContact.prefetch({ contactId: id });
		void utils.contacts.timeline.prefetch({ id });
		void utils.applications.byContact.prefetch({ contactId: id });
	}

	return (
		<Page>
			<PageHead
				title="Contacts"
				toolbar={
					<>
						<Select
							value={view}
							onValueChange={(next: View) =>
								set({ segment: next === "all" ? undefined : next })
							}
						>
							<SelectTrigger
								aria-label="Segment"
								className="w-auto text-[13px]"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{VIEWS.map((value) => (
									<SelectItem key={value} value={value}>
										{VIEW_LABEL[value]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<FilterBar
							q={q ?? ""}
							onQ={(value) => set({ q: value || undefined })}
							filters={filters}
						/>
						{(duplicates.data?.length ?? 0) > 0 && (
							<Button
								variant="outline"
								size="sm"
								className="ml-auto border-warning/40 text-warning hover:bg-warning/10 hover:text-warning"
								onClick={() => setResolving(true)}
							>
								<TriangleAlert className="text-warning" />
								{duplicates.data?.length} possible{" "}
								{duplicates.data?.length === 1 ? "duplicate" : "duplicates"}
							</Button>
						)}
					</>
				}
				actions={
					<>
						<Button variant="outline" onClick={() => sheet.open("import")}>
							Import
						</Button>
						<Button onClick={() => sheet.open("new")}>Add</Button>
					</>
				}
			/>

			<PagedList
				list={list}
				columns={COLUMNS}
				cols={cols}
				sorting={sorting}
				noun="contacts"
				empty={
					q || Object.values(values).some((v) => v.length)
						? "Nothing matches that."
						: "Nobody yet."
				}
				rowLabel={(row) => row.name || row.email || "contact"}
				onOpen={(row) => contact.open(row.id)}
				onWarm={(row) => warm(row.id)}
				rowActions={(row) => [
					{
						label: "Open",
						icon: UserRound,
						onSelect: () => contact.open(row.id),
					},
					{
						label: "Copy email",
						icon: Copy,
						disabled: !row.email,
						onSelect: () => row.email && copyText(row.email, "Email copied."),
					},
					{
						label: "Copy link to record",
						icon: LinkIcon,
						onSelect: () =>
							copyText(
								`${window.location.origin}/admin/contacts?contact=${row.id}`,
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
					<>
						<TagChooser
							onPick={(name) =>
								addTag.mutate({ target: selection.target(), tag: name })
							}
						>
							<Button size="sm" variant="outline" disabled={addTag.isPending}>
								<Tag />
								Add tag
							</Button>
						</TagChooser>
						<AddToEvent target={selection.target()} onDone={selection.clear}>
							<Button size="sm" variant="outline">
								<CalendarDays />
								Add to event
							</Button>
						</AddToEvent>
						<IssueLink target={selection.target()} onDone={selection.clear}>
							<Button size="sm">
								<FileText />
								Issue link
							</Button>
						</IssueLink>
					</>
				}
			/>

			<ConfirmDialog
				open={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
				title="Delete this contact?"
				description="They come off the list. Their links and everything you know about when they read what is kept, so this can be undone by hand."
				action="Delete"
				onConfirm={() => {
					if (removing) remove.mutate({ id: removing });
					setRemoving(null);
				}}
			/>

			{resolving && (
				<DuplicatesSheet
					onClose={() => setResolving(false)}
					onView={(id) => {
						setResolving(false);
						contact.open(id);
					}}
				/>
			)}
			{contact.value && (
				<ContactDrawer
					id={contact.value}
					listed={rows.find((row) => row.id === contact.value)}
					onClose={contact.close}
					steps={{
						prev: neighbours.prev?.id,
						next: neighbours.next?.id,
						onGo: contact.open,
					}}
				/>
			)}
			{sheet.value === "new" && (
				<NewContact segment={segmentFor(view)} onClose={sheet.close} />
			)}
			{sheet.value === "import" &&
				(view === "student" ? (
					<ImportApplications onClose={sheet.close} />
				) : (
					<ImportContacts segment={segmentFor(view)} onClose={sheet.close} />
				))}
		</Page>
	);
}

const segmentFor = (view: View): Segment => (view === "all" ? "network" : view);

type Now = { title: string; organizationId: string | null; university: string };
const NOWHERE: Now = { title: "", organizationId: null, university: "" };

function NewContact({
	segment,
	onClose,
}: {
	segment: Segment;
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const navigate = Route.useNavigate();
	const empty = { ...EMPTY_DRAFT, segment };
	const [draft, setDraft] = useState<Draft>(empty);
	const [now, setNow] = useState<Now>(NOWHERE);
	const dirty =
		!same(draft, empty) || JSON.stringify(now) !== JSON.stringify(NOWHERE);
	const guard = useUnsavedGuard(dirty, onClose);
	const ready =
		Boolean(draft.name.trim() || draft.email.trim()) &&
		!phoneError(draft.phone);
	const organizations = trpc.organizations.all.useQuery();

	const createOrganization = trpc.organizations.resolve.useMutation({
		onSuccess: async (row) => {
			await refreshPeople(utils);
			setNow((n) => ({ ...n, organizationId: row.id }));
		},
	});

	const open = (id: string) =>
		navigate({
			search: (prev) => ({ ...prev, sheet: undefined, contact: id }),
			replace: true,
		});

	const create = trpc.contacts.create.useMutation({
		onSuccess: async (row) => {
			await Promise.all([refreshPeople(utils), utils.tags.list.invalidate()]);
			toast.success(`Added ${row.name || row.email || "them"}.`, {
				action: { label: "View", onClick: () => open(row.id) },
			});
			onClose();
		},
	});

	function submit() {
		if (!ready || create.isPending) return;
		const title = now.title.trim() || null;
		const university = now.university.trim() || null;
		create.mutate({
			...toInput(draft),
			experiences: [
				...(now.organizationId || title
					? [
							{
								kind: "work" as const,
								organizationId: now.organizationId,
								title,
							},
						]
					: []),
				...(university
					? [{ kind: "education" as const, name: university }]
					: []),
			],
		});
	}

	return (
		<Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
			<SheetContent aria-describedby={undefined}>
				<form
					className="flex min-h-0 flex-1 flex-col"
					onSubmit={(e) => {
						e.preventDefault();
						submit();
					}}
				>
					<SheetHeader>
						<SheetTitle>Add somebody</SheetTitle>
					</SheetHeader>
					<SheetBody className="flex flex-col gap-4">
						<ContactFields
							draft={draft}
							onChange={setDraft}
							only="contact"
							autoFocus
						/>
						<div className="grid grid-cols-2 gap-4">
							<FloatingInput
								label="Title"
								value={now.title}
								onChange={(e) => setNow({ ...now, title: e.target.value })}
							/>
							<FloatingCombobox
								label="Organization"
								value={now.organizationId}
								onChange={(organizationId) =>
									setNow({ ...now, organizationId })
								}
								clearLabel="None"
								options={(organizations.data ?? [])
									.filter((o) => o.kind === "company")
									.map((o) => ({ value: o.id, label: o.name, hint: o.domain }))}
								onCreate={(name) =>
									createOrganization.mutate({ name, kind: "company" })
								}
							/>
							<FloatingInput
								label="University"
								value={now.university}
								onChange={(e) => setNow({ ...now, university: e.target.value })}
							/>
						</div>
						<ContactFields draft={draft} onChange={setDraft} only="crm" />
						<FloatingTextarea
							label="Notes"
							value={draft.notes}
							onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
						/>
						<TwinsNotice
							name={draft.name}
							email={draft.email}
							linkedinUrl={draft.linkedinUrl}
							onView={open}
						/>
					</SheetBody>
					<SheetFooter>
						<Button type="submit" disabled={create.isPending || !ready}>
							{create.isPending ? "Adding" : "Add"}
						</Button>
					</SheetFooter>
				</form>
				{guard.dialog}
			</SheetContent>
		</Sheet>
	);
}

function ImportContacts({
	segment,
	onClose,
}: {
	segment: Segment;
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const [text, setText] = useState("");
	const guard = useUnsavedGuard(Boolean(text.trim()), onClose);

	const run = trpc.contacts.importPaste.useMutation({
		onSuccess: async (result) => {
			await refreshPeople(utils);
			const parts = [`${result.created} added`];
			if (result.skipped.length)
				parts.push(`${result.skipped.length} already on the list`);
			if (result.invalid.length)
				parts.push(`${result.invalid.length} unreadable`);
			toast.success(parts.join(", "));
			if (result.invalid.length === 0) onClose();
			else setText(result.invalid.join("\n"));
		},
	});

	return (
		<Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
			<SheetContent className="max-w-[560px]" aria-describedby={undefined}>
				<SheetHeader>
					<SheetTitle>Paste a list</SheetTitle>
				</SheetHeader>
				<SheetBody>
					<FloatingTextarea
						label="One per line: address, Name <address>, or Name, address"
						rows={14}
						value={text}
						onChange={(e) => setText(e.target.value)}
						autoFocus
					/>
				</SheetBody>
				<SheetFooter>
					<Button
						disabled={run.isPending || !text.trim()}
						onClick={() => run.mutate({ text, segment })}
					>
						{run.isPending ? "Importing" : "Import"}
					</Button>
				</SheetFooter>
				{guard.dialog}
			</SheetContent>
		</Sheet>
	);
}
