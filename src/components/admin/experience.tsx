import {
	OrganizationLogo,
	OrganizationName,
} from "@/components/admin/organization-logo";
import { H2, SectionSkeleton, panel } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingCombobox,
	FloatingInput,
	FloatingSelect,
} from "@/components/ui/floating-field";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	type ExperienceKind,
	experienceFields,
	experiencePhase,
	formatRange,
	thisMonth,
} from "@/lib/experience";
import { KIND_OF_ENTRY } from "@/lib/organization-kind";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import type { inferRouterOutputs } from "@trpc/server";
import { Pencil, Plus, X } from "lucide-react";
import { useState } from "react";

type Entry = inferRouterOutputs<AppRouter>["experiences"]["byContact"][number];

const KIND = {
	work: { heading: "Experience", organization: "Company", title: "Title" },
	education: {
		heading: "Education",
		organization: "School",
		title: "Degree and field",
	},
} as const;

function useRefresh() {
	const utils = trpc.useUtils();
	return () => refreshPeople(utils);
}

export function ExperienceSection({
	contactId,
	kind,
}: {
	contactId: string;
	kind: ExperienceKind;
}) {
	const list = trpc.experiences.byContact.useQuery({ contactId });
	const entries = (list.data ?? []).filter((e) => e.kind === kind);
	const refresh = useRefresh();
	const remove = trpc.experiences.remove.useMutation({ onSuccess: refresh });
	const reorder = trpc.experiences.reorder.useMutation({ onSettled: refresh });
	const utils = trpc.useUtils();
	const today = thisMonth();
	const movable = entries.length > 1;

	function move(from: number, to: number) {
		const ids = entries.map((e) => e.id);
		const [moved] = ids.splice(from, 1);
		ids.splice(to, 0, moved);
		const key = { contactId };
		const before = utils.experiences.byContact.getData(key);
		void utils.experiences.byContact.cancel(key);
		utils.experiences.byContact.setData(
			key,
			(rows) =>
				rows && [
					...rows.filter((r) => r.kind !== kind),
					...ids.flatMap((id) => rows.filter((r) => r.id === id)),
				],
		);
		reorder.mutate(
			{ contactId, kind, ids },
			{ onError: () => utils.experiences.byContact.setData(key, before) },
		);
	}

	return (
		<section>
			<H2
				right={
					<EntryEditor contactId={contactId} kind={kind}>
						<Button variant="outline" size="xs">
							<Plus />
							Add
						</Button>
					</EntryEditor>
				}
			>
				{KIND[kind].heading}
			</H2>
			{list.isLoading && <SectionSkeleton />}
			{entries.length > 0 && (
				<DragDropContext
					onDragEnd={({ source, destination }) => {
						if (destination && destination.index !== source.index)
							move(source.index, destination.index);
					}}
				>
					<Droppable droppableId={kind}>
						{(list) => (
							<ul
								ref={list.innerRef}
								{...list.droppableProps}
								className={panel}
							>
								{entries.map((entry, index) => {
									const range = formatRange(entry.startOn, entry.endOn);
									const incoming =
										experiencePhase(entry, today) === "incoming" && "Incoming";
									const where = (
										<OrganizationName
											id={entry.organizationId}
											kind={KIND_OF_ENTRY[kind]}
											name={entry.organizationName}
											text={entry.name}
										/>
									);
									const [lead, second] =
										kind === "work" && entry.title
											? [entry.title, where]
											: [where, entry.title];
									const single = !second && !range && !incoming;
									return (
										<Draggable
											key={entry.id}
											draggableId={entry.id}
											index={index}
											isDragDisabled={!movable}
										>
											{(drag, state) => (
												<li
													ref={drag.innerRef}
													{...drag.draggableProps}
													{...(movable ? drag.dragHandleProps : {})}
													className={cn(
														"flex gap-3 border-b border-border bg-card px-4 py-3 outline-none last:border-b-0 focus-visible:ring-1 focus-visible:ring-input-focus focus-visible:ring-inset",
														single ? "items-center" : "items-start",
														movable && "cursor-pointer",
														state.isDragging && "border shadow-lg",
													)}
												>
													<OrganizationLogo
														logoUrl={entry.logoUrl}
														logoStyle={entry.logoStyle}
														kind={KIND_OF_ENTRY[kind]}
														size="sm"
														className={single ? undefined : "mt-0.5"}
													/>
													<div className="flex min-w-0 flex-1 flex-col gap-0.5">
														<div className="truncate text-[14px] font-medium">
															{lead}
														</div>
														{second && (
															<div className="truncate text-[13px] text-muted-foreground">
																{second}
															</div>
														)}
														{(range || incoming) && (
															<div className="text-[12.5px] text-muted-foreground tabular-nums">
																{[range, incoming].filter(Boolean).join(" · ")}
															</div>
														)}
													</div>
													<div className="flex shrink-0 items-center gap-0.5">
														<EntryEditor
															contactId={contactId}
															kind={kind}
															entry={entry}
														>
															<Button
																variant="icon"
																size="icon-xs"
																title="Edit"
															>
																<Pencil />
																<span className="sr-only">Edit</span>
															</Button>
														</EntryEditor>
														<ConfirmButton
															title="Remove this entry?"
															description="It comes off their experience. The history keeps a note that it was removed."
															action="Remove"
															onConfirm={() => remove.mutate({ id: entry.id })}
														>
															<Button
																variant="icon"
																size="icon-xs"
																title="Remove"
															>
																<X />
																<span className="sr-only">Remove</span>
															</Button>
														</ConfirmButton>
													</div>
												</li>
											)}
										</Draggable>
									);
								})}
								{list.placeholder}
							</ul>
						)}
					</Droppable>
				</DragDropContext>
			)}
		</section>
	);
}

const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];
const NO_MONTH = "none";
const MONTH_OPTIONS = [
	{ value: NO_MONTH, label: "No month" },
	...MONTHS.map((label, i) => ({
		value: String(i + 1).padStart(2, "0"),
		label,
	})),
];

type DateDraft = { month: string; year: string };
const toDraft = (value: string | null): DateDraft => {
	const [year = "", month = NO_MONTH] = (value ?? "").split("-");
	return { year, month };
};
const fromDraft = (d: DateDraft) =>
	d.month === NO_MONTH ? d.year : `${d.year.trim()}-${d.month}`;

function DateFields({
	label,
	value,
	onChange,
	error,
}: {
	label: string;
	value: DateDraft;
	onChange: (next: DateDraft) => void;
	error?: string | null;
}) {
	return (
		<>
			<FloatingSelect
				label={`${label} month`}
				value={value.month}
				onChange={(month) => onChange({ ...value, month })}
				options={MONTH_OPTIONS}
			/>
			<FloatingInput
				label={`${label} year`}
				inputMode="numeric"
				maxLength={4}
				value={value.year}
				onChange={(e) => onChange({ ...value, year: e.target.value })}
				error={error}
			/>
		</>
	);
}

function EntryEditor({
	contactId,
	kind,
	entry,
	children,
}: {
	contactId: string;
	kind: ExperienceKind;
	entry?: Entry;
	children: React.ReactNode;
}) {
	const utils = trpc.useUtils();
	const refresh = useRefresh();
	const organizations = trpc.organizations.all.useQuery();
	const [open, setOpen] = useState(false);
	const blank = () => ({
		organizationId: entry?.organizationId ?? null,
		name: entry?.organizationId ? null : (entry?.name ?? null),
		title: entry?.title ?? "",
		start: toDraft(entry?.startOn ?? null),
		end: toDraft(entry?.endOn ?? null),
	});
	const [draft, setDraft] = useState(blank);

	const done = async () => {
		await refresh();
		setOpen(false);
	};
	const add = trpc.experiences.add.useMutation({ onSuccess: done });
	const update = trpc.experiences.update.useMutation({ onSuccess: done });
	const resolve = trpc.organizations.resolve.useMutation({
		onSuccess: async (row) => {
			await refreshPeople(utils);
			setDraft((d) => ({ ...d, organizationId: row.id, name: null }));
		},
	});

	const parsed = experienceFields.safeParse({
		kind,
		organizationId: draft.organizationId,
		name: draft.organizationId ? null : draft.name,
		title: draft.title,
		startOn: fromDraft(draft.start),
		endOn: fromDraft(draft.end),
	});
	const errorAt = (field: "startOn" | "endOn") =>
		parsed.error?.issues.find((i) => i.path[0] === field)?.message ?? null;
	const pending = add.isPending || update.isPending;

	function submit() {
		if (!parsed.success || pending) return;
		if (entry) update.mutate({ id: entry.id, entry: parsed.data });
		else add.mutate({ contactId, entry: parsed.data });
	}

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				if (next) setDraft(blank());
				setOpen(next);
			}}
		>
			<PopoverTrigger asChild>{children}</PopoverTrigger>
			<PopoverContent align="end" className="w-[420px] p-4">
				<form
					className="flex flex-col gap-3"
					onSubmit={(e) => {
						e.preventDefault();
						submit();
					}}
				>
					<FloatingCombobox
						label={KIND[kind].organization}
						value={draft.organizationId}
						onChange={(organizationId) =>
							setDraft({
								...draft,
								organizationId,
								name: organizationId ? null : draft.name,
							})
						}
						clearLabel={draft.name ? `${draft.name} (as typed)` : "None"}
						options={(organizations.data ?? [])
							.filter((o) => o.kind === KIND_OF_ENTRY[kind])
							.map((o) => ({ value: o.id, label: o.name, hint: o.domain }))}
						onCreate={(name) =>
							resolve.mutate({ name, kind: KIND_OF_ENTRY[kind] })
						}
					/>
					<FloatingInput
						label={KIND[kind].title}
						value={draft.title}
						onChange={(e) => setDraft({ ...draft, title: e.target.value })}
					/>
					<div className="grid grid-cols-2 gap-3">
						<DateFields
							label="Start"
							value={draft.start}
							onChange={(start) => setDraft({ ...draft, start })}
							error={errorAt("startOn")}
						/>
						<DateFields
							label="End"
							value={draft.end}
							onChange={(end) => setDraft({ ...draft, end })}
							error={errorAt("endOn")}
						/>
					</div>
					<div className="flex justify-end">
						<Button
							type="submit"
							size="sm"
							disabled={!parsed.success || pending}
						>
							{pending ? "Saving" : entry ? "Save" : "Add"}
						</Button>
					</div>
				</form>
			</PopoverContent>
		</Popover>
	);
}
