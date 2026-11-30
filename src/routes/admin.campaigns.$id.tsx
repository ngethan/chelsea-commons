import { FilterBar } from "@/components/admin/filter-bar";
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
	Mono,
	Page,
	PageBody,
	PageHead,
	PageScroll,
	TableFoot,
	Tinted,
} from "@/components/admin/primitives";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingInput,
	FloatingTextarea,
} from "@/components/ui/floating-field";
import { TableBody } from "@/components/ui/table";
import { useRecordDraft } from "@/hooks/use-record-draft";
import { APPLICATION_STAGES, APPLICATION_STAGE_LABEL } from "@/lib/application";
import {
	CAMPAIGN_STATUS_TEXT,
	DELIVERED,
	EMPTY_FILTER,
	EXCLUSION_LABEL,
	MERGE_FIELD,
	RECIPIENT_STATUSES,
	RECIPIENT_STATUS_TEXT,
	type RecipientFilter,
	type RecipientStatus,
	filterIsEmpty,
	sameFilter,
} from "@/lib/campaign";
import { formatMonthDayTime } from "@/lib/format";
import { SEGMENTS, SEGMENT_LABEL } from "@/lib/segment";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import { keepPreviousData } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

export const Route = createFileRoute("/admin/campaigns/$id")({
	validateSearch: z.object({ q: z.string().optional() }),
	component: () => <CampaignPage key={Route.useParams().id} />,
});

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const isDelivered = (status: RecipientStatus) =>
	(DELIVERED as readonly RecipientStatus[]).includes(status);

type Draft = {
	name: string;
	subject: string;
	body: string;
	filter: RecipientFilter;
};

const BLANK: Draft = { name: "", subject: "", body: "", filter: EMPTY_FILTER };

function CampaignPage() {
	const { id } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const utils = trpc.useUtils();
	const status = trpc.campaigns.status.useQuery();
	const detail = trpc.campaigns.byId.useQuery({ id });
	const c = detail.data?.campaign;
	const isDraft = c?.status === "draft";
	const off = status.data?.configured === false;

	const form = useRecordDraft<Draft>(
		c && { name: c.name, subject: c.subject, body: c.body, filter: c.filter },
	);
	const draft = form.draft ?? BLANK;
	const { setDraft } = form;
	const dirty =
		form.changed.some((key) => key !== "filter") ||
		(!!c && !sameFilter(draft.filter, c.filter));

	const preview = trpc.campaigns.preview.useQuery(
		{ filter: draft.filter },
		{ enabled: isDraft, placeholderData: keepPreviousData },
	);
	const eligible = preview.data?.eligible ?? 0;

	const body = useRef<HTMLTextAreaElement>(null);
	function insertMergeField() {
		const el = body.current;
		const at = el?.selectionStart ?? draft.body.length;
		const end = el?.selectionEnd ?? at;
		setDraft({
			...draft,
			body: draft.body.slice(0, at) + MERGE_FIELD + draft.body.slice(end),
		});
		el?.focus();
	}

	const refresh = () =>
		Promise.all([
			utils.campaigns.byId.invalidate({ id }),
			utils.campaigns.recipients.invalidate({ id }),
			utils.campaigns.list.invalidate(),
		]);

	const save = trpc.campaigns.update.useMutation({
		onSuccess: async () => {
			await refresh();
			toast.success("Saved.");
		},
	});

	const remove = trpc.campaigns.remove.useMutation({
		onSuccess: async () => {
			await utils.campaigns.list.invalidate();
			toast.success("Deleted.");
			navigate({ to: "/admin/campaigns" });
		},
	});

	const test = trpc.campaigns.sendTest.useMutation({
		onSuccess: (r) => toast.success(`Sent to ${r.to}.`),
	});

	const start = trpc.campaigns.send.useMutation({ meta: { toast: false } });
	const sending = useCampaignSend(id, refresh);
	const [confirming, setConfirming] = useState(false);
	const [removing, setRemoving] = useState(false);

	const counts = detail.data?.counts;
	const meta = !c ? undefined : off ? (
		"Sending is off. RESEND_API_KEY is not set."
	) : sending.stopped ? (
		<Tinted tone="warning">{sending.stopped}</Tinted>
	) : (
		<Tinted tone={CAMPAIGN_STATUS_TEXT[c.status].tone}>
			{sending.running ? "Sending" : CAMPAIGN_STATUS_TEXT[c.status].label}
			{c.status === "sent" && c.sentAt
				? ` ${formatMonthDayTime(c.sentAt)}`
				: ""}
		</Tinted>
	);

	return (
		<Page>
			<PageHead
				loading={!c}
				title={c?.name || "Untitled"}
				crumbs={[
					{ label: "Campaigns", to: "/admin/campaigns" },
					{ label: c?.name ?? "" },
				]}
				meta={meta}
				actions={
					!c ? undefined : isDraft ? (
						<>
							<Button variant="outline" onClick={() => setRemoving(true)}>
								<Trash2 />
								Delete
							</Button>
							<Button
								variant="outline"
								disabled={off || dirty || test.isPending}
								onClick={() => test.mutate({ id })}
							>
								Send test
							</Button>
							<Button
								disabled={
									off ||
									dirty ||
									sending.running ||
									preview.isFetching ||
									eligible === 0
								}
								onClick={() => setConfirming(true)}
							>
								<Send />
								Send
							</Button>
						</>
					) : c.status === "sending" ? (
						<Button
							disabled={off || sending.running}
							onClick={() => sending.run()}
						>
							<Send />
							{sending.running ? "Sending" : "Resume"}
						</Button>
					) : undefined
				}
			/>

			<PageScroll>
				<PageBody className="flex max-w-3xl flex-col gap-4">
					<H2
						className="mb-0"
						right={
							isDraft && (
								<div className="flex items-center gap-2">
									<Button
										size="xs"
										variant="outline"
										onClick={insertMergeField}
									>
										First name
									</Button>
									<Button
										size="xs"
										disabled={!dirty || save.isPending}
										onClick={() => {
											const sent = draft;
											save.mutate(
												{ id, ...sent },
												{ onSuccess: () => form.saved(sent) },
											);
										}}
									>
										Save
									</Button>
								</div>
							)
						}
					>
						Message
					</H2>
					<FloatingInput
						label="Name"
						value={draft.name}
						disabled={!isDraft}
						onChange={(e) => setDraft({ ...draft, name: e.target.value })}
					/>
					<FloatingInput
						label="Subject"
						value={draft.subject}
						disabled={!isDraft}
						onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
					/>
					<FloatingTextarea
						ref={body}
						label="Body"
						rows={14}
						value={draft.body}
						disabled={!isDraft}
						onChange={(e) => setDraft({ ...draft, body: e.target.value })}
					/>
				</PageBody>

				{c && isDraft && (
					<Audience
						filter={draft.filter}
						onFilter={(filter) => setDraft({ ...draft, filter })}
						q={search.q ?? ""}
						excluded={preview.data?.excluded}
						loading={preview.isLoading}
					/>
				)}
				{c && !isDraft && <Recipients id={id} />}
			</PageScroll>

			{isDraft ? (
				<TableFoot
					shown={eligible}
					total={eligible}
					noun={eligible === 1 ? "recipient" : "recipients"}
				>
					{preview.data?.excluded.length ? (
						<span>{preview.data.excluded.length} excluded</span>
					) : null}
				</TableFoot>
			) : counts ? (
				<TableFoot
					shown={DELIVERED.reduce((n, s) => n + counts[s], 0)}
					total={Object.values(counts).reduce((a, b) => a + b, 0)}
					noun="sent"
				>
					{RECIPIENT_STATUSES.filter((s) => !isDelivered(s))
						.filter((s) => counts[s] > 0)
						.map((s) => (
							<span key={s}>
								{counts[s]} {RECIPIENT_STATUS_TEXT[s].label.toLowerCase()}
							</span>
						))}
					{counts.bounced > 0 && <span>{counts.bounced} bounced</span>}
					{counts.complained > 0 && (
						<span>{counts.complained} spam reports</span>
					)}
				</TableFoot>
			) : null}

			<ConfirmDialog
				open={confirming}
				onOpenChange={setConfirming}
				title={`Send to ${eligible} ${eligible === 1 ? "person" : "people"}?`}
				description="It goes out now, from hey@chelseacommons.co, and cannot be taken back."
				action="Send"
				onConfirm={() => {
					setConfirming(false);
					sending.run(() => start.mutateAsync({ id }));
				}}
			/>

			<ConfirmDialog
				open={removing}
				onOpenChange={setRemoving}
				title="Delete this campaign?"
				description="It has not been sent, so nothing else goes with it."
				action="Delete"
				onConfirm={() => {
					setRemoving(false);
					remove.mutate({ id });
				}}
			/>
		</Page>
	);
}

function useCampaignSend(id: string, refresh: () => Promise<unknown>) {
	const batch = trpc.campaigns.sendBatch.useMutation({
		meta: { toast: false },
	});
	const [running, setRunning] = useState(false);
	const [stopped, setStopped] = useState<string | null>(null);

	useEffect(() => {
		if (!running) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [running]);

	async function run(first?: () => Promise<unknown>) {
		setRunning(true);
		setStopped(null);
		try {
			await first?.();
			let idle = 0;
			for (;;) {
				const p = await batch.mutateAsync({ id });
				await refresh();
				if (p.stop) {
					setStopped(p.stop);
					break;
				}
				if (p.done) {
					toast.success("Sent.");
					break;
				}
				if (p.claimed > 0) idle = 0;
				else if (++idle > 18) {
					setStopped("Some are still in flight. Resume in a minute.");
					break;
				} else await pause(5000);
			}
		} catch (err) {
			setStopped(err instanceof Error ? err.message : "Sending stopped.");
			await refresh();
		} finally {
			setRunning(false);
		}
	}

	return { run, running, stopped };
}

type Excluded = {
	id: string;
	name: string | null;
	email: string | null;
	reason: keyof typeof EXCLUSION_LABEL;
};

const EXCLUDED_COLUMNS: Column<Excluded>[] = [
	{
		id: "excluded",
		head: "Excluded",
		skeleton: "text",
		cell: (row) => row.name || "Unnamed",
	},
	{
		id: "email",
		head: "Email",
		width: 280,
		className: "hidden md:table-cell",
		skeleton: "mono",
		cell: (row) => <Mono className="text-[12.5px]">{row.email || "—"}</Mono>,
	},
	{
		id: "reason",
		head: "Why",
		width: 160,
		cellClassName: "text-muted-foreground",
		skeleton: "text",
		cell: (row) => EXCLUSION_LABEL[row.reason],
	},
];

function Audience({
	filter,
	onFilter,
	q,
	excluded,
	loading,
}: {
	filter: RecipientFilter;
	onFilter: (filter: RecipientFilter) => void;
	q: string;
	excluded?: Excluded[];
	loading: boolean;
}) {
	const navigate = Route.useNavigate();
	const tags = trpc.tags.list.useQuery();
	const cycles = trpc.applications.cycles.useQuery();
	const cols = useColumns("campaign-excluded", EXCLUDED_COLUMNS);

	const set =
		<K extends keyof RecipientFilter>(key: K) =>
		(values: string[]) =>
			onFilter({ ...filter, [key]: values as RecipientFilter[K] });
	const options = (values: string[]) =>
		[...new Set(values)].sort().map((v) => ({ value: v, label: v }));

	const needle = q.trim().toLowerCase();
	const rows = (excluded ?? []).filter(
		(row) =>
			!needle ||
			[row.name, row.email].some((f) => f?.toLowerCase().includes(needle)),
	);

	return (
		<>
			<div className="flex flex-wrap items-center gap-2 border-y border-border px-4 py-2.5 md:px-8">
				<FilterBar
					q={q}
					onQ={(value) =>
						navigate({
							search: (prev) => ({ ...prev, q: value || undefined }),
							replace: true,
						})
					}
					filters={[
						{
							key: "segment",
							label: "Segment",
							value: filter.segments,
							onChange: set("segments"),
							options: SEGMENTS.map((s) => ({
								value: s,
								label: SEGMENT_LABEL[s],
							})),
						},
						{
							key: "tag",
							label: "Tag",
							value: filter.tags,
							onChange: set("tags"),
							options: (tags.data ?? []).map((t) => ({
								value: t.name,
								label: t.name,
							})),
						},
						{
							key: "program",
							label: "Program",
							value: filter.programs,
							onChange: set("programs"),
							options: options((cycles.data ?? []).map((r) => r.program)),
						},
						{
							key: "cycle",
							label: "Cycle",
							value: filter.cycles,
							onChange: set("cycles"),
							options: options((cycles.data ?? []).map((r) => r.cycle)),
						},
						{
							key: "stage",
							label: "Stage",
							value: filter.stages,
							onChange: set("stages"),
							options: APPLICATION_STAGES.map((s) => ({
								value: s,
								label: APPLICATION_STAGE_LABEL[s],
							})),
						},
					]}
				/>
			</div>
			<ListTable>
				<ListHead columns={EXCLUDED_COLUMNS} cols={cols} />
				<TableBody>
					{loading && <ListSkeleton columns={EXCLUDED_COLUMNS} rows={3} />}
					{rows.map((row) => (
						<ListRow
							key={row.id}
							row={row}
							columns={EXCLUDED_COLUMNS}
							onClick={() =>
								window.open(`/admin/contacts?contact=${row.id}`, "_blank")
							}
						/>
					))}
				</TableBody>
			</ListTable>
			{!loading && rows.length === 0 && (
				<Empty>
					{filterIsEmpty(filter) ? "No filter." : "Nobody excluded."}
				</Empty>
			)}
		</>
	);
}

type Recipient =
	inferRouterOutputs<AppRouter>["campaigns"]["recipients"][number];

const RECIPIENT_COLUMNS: Column<Recipient>[] = [
	{
		id: "person",
		head: "Person",
		skeleton: "lines",
		cell: (row) => (
			<>
				<div className="truncate">{row.name || row.email}</div>
				{row.name && (
					<Mono className="mt-0.5 block truncate text-[12px]">{row.email}</Mono>
				)}
			</>
		),
	},
	{
		id: "status",
		head: "Status",
		width: 120,
		skeleton: "text",
		cell: (row) => {
			const s = RECIPIENT_STATUS_TEXT[row.status];
			return <Tinted tone={s.tone}>{s.label}</Tinted>;
		},
	},
	{
		id: "error",
		head: "Error",
		width: 280,
		className: "hidden md:table-cell",
		cellClassName: "text-muted-foreground",
		skeleton: "text",
		cell: (row) => row.error || "—",
	},
	{
		id: "sent",
		head: "Sent",
		width: 150,
		className: "hidden lg:table-cell",
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "date",
		cell: (row) =>
			isDelivered(row.status) ? formatMonthDayTime(row.sentAt) : "—",
	},
];

function Recipients({ id }: { id: string }) {
	const list = trpc.campaigns.recipients.useQuery({ id });
	const cols = useColumns("campaign-recipients", RECIPIENT_COLUMNS);
	const rows = list.data ?? [];

	return (
		<ListTable className="border-t border-border">
			<ListHead columns={RECIPIENT_COLUMNS} cols={cols} />
			<TableBody>
				{list.isLoading && (
					<ListSkeleton columns={RECIPIENT_COLUMNS} rows={6} />
				)}
				{rows.map((row) => (
					<ListRow
						key={row.id}
						row={row}
						columns={RECIPIENT_COLUMNS}
						className="cursor-default"
					/>
				))}
			</TableBody>
		</ListTable>
	);
}
