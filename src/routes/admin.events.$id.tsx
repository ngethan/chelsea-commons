import { addedToast } from "@/components/admin/add-to-event";
import {
	ContactDrawer,
	contactDrawerSearch,
} from "@/components/admin/contact-drawer";
import {
	type Column,
	ListHead,
	ListRow,
	ListSkeleton,
	useColumns,
} from "@/components/admin/list";
import {
	Empty,
	H2,
	ListTable,
	Page,
	PageHead,
	PageScroll,
	TableFoot,
} from "@/components/admin/primitives";
import { ContactPicker } from "@/components/admin/recipients-picker";
import { RowMenu } from "@/components/admin/row-menu";
import { useSearchState } from "@/components/admin/search-state";
import { useNeighbours } from "@/components/admin/stepper";
import { ConfirmButton, ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingDate,
	FloatingInput,
	FloatingTextarea,
} from "@/components/ui/floating-field";
import { TableBody } from "@/components/ui/table";
import { useRecordDraft } from "@/hooks/use-record-draft";
import { copyText } from "@/lib/clipboard";
import { formatDay } from "@/lib/format";
import {
	SHEET_HEADERS,
	type SheetRow,
	guestRows,
	sheetCsv,
	sheetTsv,
} from "@/lib/guest-sheet";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/client";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	Copy,
	Download,
	ExternalLink,
	Plus,
	Sheet as SheetIcon,
	Trash2,
	X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";

export const Route = createFileRoute("/admin/events/$id")({
	head: () => ({ meta: [{ title: "Admin | Event" }] }),
	validateSearch: z.object({
		...contactDrawerSearch,
		pick: z.enum(["guests"]).optional(),
	}),
	component: () => <EventPage key={Route.useParams().id} />,
});

type Guest = { id: string; cells: SheetRow };

const WIDTHS = [undefined, 140, 150, 220, 180, 220, 180, 240, 360];

const COLUMNS: Column<Guest>[] = SHEET_HEADERS.map((head, i) => ({
	id: `c${i}`,
	head,
	width: WIDTHS[i],
	skeleton: "text",
	cellClassName: i === 0 ? "font-medium" : "text-muted-foreground",
	cell: (row) => row.cells[i] || "—",
}));

type Draft = { name: string; date: string; notes: string };

function download(name: string, text: string) {
	const url = URL.createObjectURL(
		new Blob([text], { type: "text/csv;charset=utf-8" }),
	);
	const a = document.createElement("a");
	a.href = url;
	a.download = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Guests"}.csv`;
	a.click();
	URL.revokeObjectURL(url);
}

function EventPage() {
	const { id } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const { drawer } = useSearchState(search);
	const contact = drawer("contact", { history: true });
	const pick = drawer("pick");
	const cols = useColumns("event-guests", COLUMNS);
	const utils = trpc.useUtils();
	const detail = trpc.events.byId.useQuery({ id });
	const row = detail.data?.event;
	const sources = detail.data?.guests;
	const guests = useMemo(() => {
		const list = sources ?? [];
		const cells = guestRows(list);
		return list.map((g, i) => ({ id: g.id, cells: cells[i] }));
	}, [sources]);
	const ids = useMemo(() => guests.map((g) => g.id), [guests]);
	const neighbours = useNeighbours(ids, (g) => g === contact.value);

	const integrations = trpc.integrations.list.useQuery();
	const sheets = integrations.data?.find((r) => r.provider === "sheets");
	const connected = !!sheets?.connectedAt && !sheets.stale;

	const { draft, setDraft, dirty, saved } = useRecordDraft<Draft>(
		row && { name: row.name, date: row.date ?? "", notes: row.notes ?? "" },
	);

	const refresh = () =>
		Promise.all([
			utils.events.byId.invalidate({ id }),
			utils.events.list.invalidate(),
		]);

	const save = trpc.events.update.useMutation({
		onSuccess: async () => {
			await refresh();
			toast.success("Saved.");
		},
	});
	const remove = trpc.events.remove.useMutation({
		onSuccess: async () => {
			await utils.events.list.invalidate();
			toast.success("Deleted.");
			navigate({ to: "/admin/events" });
		},
	});
	const add = trpc.events.addGuests.useMutation({
		onSuccess: async (result) => {
			await refresh();
			addedToast(result);
			pick.close();
		},
	});
	const removeGuest = trpc.events.removeGuests.useMutation({
		onSuccess: refresh,
	});
	const reorder = trpc.events.reorderGuests.useMutation({
		onSettled: refresh,
	});
	const [gone, setGone] = useState(false);
	const publish = trpc.events.publish.useMutation({
		onSuccess: async (result) => {
			if (result.status === "gone") {
				setGone(true);
				return;
			}
			await refresh();
			toast.success("Published.");
		},
	});

	function move(from: number, to: number) {
		const order = [...ids];
		const [moved] = order.splice(from, 1);
		order.splice(to, 0, moved);
		const key = { id };
		const before = utils.events.byId.getData(key);
		void utils.events.byId.cancel(key);
		utils.events.byId.setData(
			key,
			(data) =>
				data && {
					...data,
					guests: order.flatMap((g) => data.guests.filter((x) => x.id === g)),
				},
		);
		reorder.mutate(
			{ eventId: id, contactIds: order },
			{ onError: () => utils.events.byId.setData(key, before) },
		);
	}

	const name = row?.name ?? "";
	const rows = guests.map((g) => g.cells);
	const movable = guests.length > 1;

	return (
		<Page>
			<PageHead
				loading={!row}
				title={row?.name || "Untitled"}
				crumbs={[{ label: "Events", to: "/admin/events" }, { label: name }]}
				meta={row?.date ? formatDay(row.date) : undefined}
				actions={
					row && (
						<>
							<ConfirmButton
								title="Delete this event?"
								description="The guest list goes with it. The people stay on the list, and a published sheet stays in Drive."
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
											date: sent.date || null,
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
							<FloatingDate
								label="Date"
								value={draft.date}
								onChange={(date) => setDraft({ ...draft, date })}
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
				{row && (
					<section className="px-4 pt-8 pb-4 md:px-8">
						<H2
							className="mb-0"
							right={
								<div className="flex items-center gap-2">
									<Button
										size="xs"
										variant="outline"
										disabled={rows.length === 0}
										onClick={() =>
											copyText(sheetTsv(rows), "Copied for Sheets.")
										}
									>
										<Copy />
										Copy for Sheets
									</Button>
									<Button
										size="xs"
										variant="outline"
										disabled={rows.length === 0}
										onClick={() => download(name, sheetCsv(rows))}
									>
										<Download />
										Download CSV
									</Button>
									{row.spreadsheetUrl && (
										<Button size="xs" variant="outline" asChild>
											<a
												href={row.spreadsheetUrl}
												target="_blank"
												rel="noreferrer"
											>
												<ExternalLink />
												Open sheet
											</a>
										</Button>
									)}
									{connected ? (
										<Button
											size="xs"
											variant="outline"
											disabled={publish.isPending}
											onClick={() => publish.mutate({ id })}
										>
											<SheetIcon />
											{publish.isPending
												? "Publishing"
												: "Publish to Google Sheets"}
										</Button>
									) : (
										<Button size="xs" variant="outline" asChild>
											<Link to="/admin/settings/integrations">
												<SheetIcon />
												Connect Google Sheets to publish
											</Link>
										</Button>
									)}
									<Button size="xs" onClick={() => pick.open("guests")}>
										<Plus />
										Add
									</Button>
								</div>
							}
						>
							Guests
						</H2>
					</section>
				)}
				<ListTable>
					<ListHead columns={COLUMNS} cols={cols} />
					<DragDropContext
						onDragEnd={({ source, destination }) => {
							if (destination && destination.index !== source.index)
								move(source.index, destination.index);
						}}
					>
						<Droppable droppableId="guests">
							{(drop) => (
								<TableBody ref={drop.innerRef} {...drop.droppableProps}>
									{detail.isLoading && (
										<ListSkeleton columns={COLUMNS} rows={6} />
									)}
									{guests.map((guest, index) => (
										<Draggable
											key={guest.id}
											draggableId={guest.id}
											index={index}
											isDragDisabled={!movable}
										>
											{(drag, state) => (
												<RowMenu
													actions={[
														{
															label: "Remove from event",
															icon: X,
															onSelect: () =>
																removeGuest.mutate({
																	eventId: id,
																	contactIds: [guest.id],
																}),
														},
													]}
												>
													<ListRow
														ref={drag.innerRef}
														{...drag.draggableProps}
														{...(movable ? drag.dragHandleProps : {})}
														row={guest}
														columns={COLUMNS}
														lit={guest.id === contact.value}
														className={cn(
															state.isDragging && "table bg-card shadow-lg",
														)}
														onClick={() => contact.open(guest.id)}
													/>
												</RowMenu>
											)}
										</Draggable>
									))}
									{drop.placeholder}
								</TableBody>
							)}
						</Droppable>
					</DragDropContext>
				</ListTable>
				{!detail.isLoading && guests.length === 0 && <Empty>Nobody yet.</Empty>}
			</PageScroll>

			<TableFoot
				shown={guests.length}
				total={guests.length}
				noun={guests.length === 1 ? "guest" : "guests"}
			/>

			{pick.value === "guests" && row && (
				<ContactPicker
					title="Add guests"
					description={name}
					marked={ids}
					markedLabel="on the list"
					pending={add.isPending}
					onAdd={(target) => add.mutate({ eventId: id, target })}
					onClose={pick.close}
				/>
			)}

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

			<ConfirmDialog
				open={gone}
				onOpenChange={setGone}
				title="That sheet is gone"
				description="It was deleted, or it is in somebody else's Drive. A new one goes in yours."
				action="Make a new one"
				onConfirm={() => {
					setGone(false);
					publish.mutate({ id, fresh: true });
				}}
			/>
		</Page>
	);
}
