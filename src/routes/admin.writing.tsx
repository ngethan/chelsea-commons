import {
	type Column,
	PagedList,
	useColumns,
	useListSelection,
} from "@/components/admin/list";
import {
	FilterTabs,
	Mono,
	Page,
	PageHead,
	Tinted,
} from "@/components/admin/primitives";
import { useSearchState } from "@/components/admin/search-state";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";
import { formatDate } from "@/lib/format";
import { POST_KIND_LABEL } from "@/lib/post-state";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import {
	Outlet,
	createFileRoute,
	useMatches,
	useNavigate,
} from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import {
	ExternalLink,
	Eye,
	EyeOff,
	FileText,
	Link as LinkIcon,
	Trash2,
	Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";

const FILTERS = ["all", "posts", "letters", "drafts"] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_LABEL: Record<Filter, string> = {
	all: "All",
	posts: "Posts",
	letters: "Letters",
	drafts: "Drafts",
};

const FILTER_MATCH: Record<
	Filter,
	(row: { kind: string; status: string }) => boolean
> = {
	all: () => true,
	posts: (row) => row.kind === "post",
	letters: (row) => row.kind === "letter",
	drafts: (row) => row.status === "draft",
};

export const Route = createFileRoute("/admin/writing")({
	head: () => ({ meta: [{ title: "Admin | Writing" }] }),
	validateSearch: z.object({ show: z.enum(FILTERS).optional() }),
	component: Writing,
});

function Writing() {
	const isDetail = useMatches().some((match) =>
		match.routeId.startsWith("/admin/writing/$"),
	);
	if (isDetail) return <Outlet />;

	return <WritingList />;
}

type Row = inferRouterOutputs<AppRouter>["posts"]["list"][number];

const COLUMNS: Column<Row>[] = [
	{
		id: "title",
		head: "Title",
		skeleton: "text",
		cellClassName: "truncate font-medium",
		cell: (row) => row.name,
	},
	{
		id: "slug",
		head: "Slug",
		width: 240,
		className: "hidden md:table-cell",
		skeleton: "mono",
		cell: (row) => <Mono className="truncate text-[12.5px]">{row.slug}</Mono>,
	},
	{
		id: "status",
		head: "Status",
		width: 110,
		skeleton: "text",
		cell: (row) =>
			row.status === "draft" ? (
				<Tinted tone="neutral">Draft</Tinted>
			) : row.kind === "letter" ? (
				<Tinted tone="primary">{POST_KIND_LABEL[row.kind]}</Tinted>
			) : row.visibility === "private" ? (
				<Tinted tone="neutral">Unlisted</Tinted>
			) : (
				<Tinted tone="success">Public</Tinted>
			),
	},
	{
		id: "updated",
		head: "Updated",
		width: 130,
		className: "hidden md:table-cell",
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "date",
		cell: (row) => formatDate(row.updatedAt),
	},
	{
		id: "recipients",
		head: "Sent to",
		width: 100,
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "number",
		cell: (row) => row.recipients || "—",
	},
	{
		id: "opened",
		head: "Opened",
		width: 100,
		cellClassName: "tabular-nums",
		skeleton: "number",
		cell: (row) => (row.recipients ? row.opened : "—"),
	},
];

function WritingList() {
	const navigate = useNavigate();
	const utils = trpc.useUtils();
	const search = Route.useSearch();
	const { set } = useSearchState(search);
	const show = search.show ?? "all";
	const cols = useColumns("writing", COLUMNS);
	const list = trpc.posts.list.useQuery();
	const [removing, setRemoving] = useState<string | null>(null);
	const [removingMany, setRemovingMany] = useState(false);

	const all = list.data ?? [];
	const rows = useMemo(() => all.filter(FILTER_MATCH[show]), [all, show]);
	const selection = useListSelection(rows, {
		matching: rows.length,
		filter: show,
		settled: true,
	});
	const ids = rows.filter((row) => selection.has(row.id)).map((row) => row.id);

	const create = trpc.posts.create.useMutation({
		onSuccess: async (row) => {
			await utils.posts.list.invalidate();
			navigate({ to: "/admin/writing/$id", params: { id: row.id } });
		},
	});

	const done = async (message: string) => {
		await utils.posts.list.invalidate();
		toast.success(message);
		selection.clear();
	};

	const publish = trpc.posts.publish.useMutation({
		onSuccess: (r) =>
			done(
				`${r.published} published${r.skipped ? `, ${r.skipped} already were` : ""}.`,
			),
	});

	const unpublish = trpc.posts.unpublish.useMutation({
		onSuccess: (r) => done(`${r.unpublished} back to drafts.`),
	});

	const setVisibility = trpc.posts.setVisibility.useMutation({
		onSuccess: (r) =>
			done(
				`${r.changed} changed${r.skipped ? `, ${r.skipped} left alone` : ""}.`,
			),
	});

	const remove = trpc.posts.remove.useMutation({
		onSuccess: (r) =>
			done(
				r.kept.length === 0
					? `${r.deleted} deleted.`
					: `${r.deleted} deleted. Kept ${r.kept.slice(0, 3).join(", ")}${r.kept.length > 3 ? ` and ${r.kept.length - 3} more` : ""}: already sent.`,
			),
	});

	const busy =
		publish.isPending ||
		unpublish.isPending ||
		setVisibility.isPending ||
		remove.isPending;

	const open = (id: string) =>
		navigate({ to: "/admin/writing/$id", params: { id } });

	return (
		<Page>
			<PageHead
				title="Writing"
				actions={
					<Button onClick={() => create.mutate({})} disabled={create.isPending}>
						New
					</Button>
				}
				toolbar={
					<FilterTabs
						value={show}
						onChange={(next) =>
							set({ show: next === "all" ? undefined : next })
						}
						options={FILTERS.map((value) => ({
							value,
							label: FILTER_LABEL[value],
							count: all.filter(FILTER_MATCH[value]).length,
						}))}
					/>
				}
			/>

			<PagedList
				list={{
					rows,
					counts: { matching: rows.length, total: all.length },
					loading: list.isLoading,
					selection,
				}}
				columns={COLUMNS}
				cols={cols}
				noun="posts"
				empty="Nothing yet."
				selectAllLabel="Select everything shown"
				skeletonRows={5}
				rowLabel={(row) => row.name}
				onOpen={(row) => open(row.id)}
				rowActions={(row) => [
					{
						label: "Open",
						icon: FileText,
						onSelect: () => open(row.id),
					},
					{
						label: "Copy public link",
						icon: ExternalLink,
						disabled: row.status !== "published",
						onSelect: () =>
							copyText(
								`${window.location.origin}/writing/${row.slug}`,
								"Link copied.",
							),
					},
					{
						label: "Copy link to record",
						icon: LinkIcon,
						onSelect: () =>
							copyText(
								`${window.location.origin}/admin/writing/${row.id}`,
								"Link copied.",
							),
					},
					"separator",
					{
						label: "Delete",
						icon: Trash2,
						disabled: row.recipients > 0,
						onSelect: () => setRemoving(row.id),
					},
				]}
				bulk={
					<>
						<Button
							size="sm"
							variant="outline"
							disabled={busy}
							onClick={() =>
								setVisibility.mutate({ ids, visibility: "public" })
							}
						>
							<Eye />
							List
						</Button>
						<Button
							size="sm"
							variant="outline"
							disabled={busy}
							onClick={() =>
								setVisibility.mutate({ ids, visibility: "private" })
							}
						>
							<EyeOff />
							Unlist
						</Button>
						<Button
							size="sm"
							variant="outline"
							disabled={busy}
							onClick={() => unpublish.mutate({ ids })}
						>
							Unpublish
						</Button>
						<Button
							size="sm"
							variant="outline"
							disabled={busy}
							onClick={() => setRemovingMany(true)}
						>
							<Trash2 />
							Delete
						</Button>
						<Button
							size="sm"
							disabled={busy}
							onClick={() => publish.mutate({ ids })}
						>
							<Upload />
							Publish
						</Button>
					</>
				}
			/>

			<ConfirmDialog
				open={removingMany}
				onOpenChange={setRemovingMany}
				title={`Delete ${ids.length} ${ids.length === 1 ? "post" : "posts"}?`}
				description="Their revisions go with them. Anything somebody has been sent is kept, and the toast says which."
				action="Delete"
				onConfirm={() => {
					remove.mutate({ ids });
					setRemovingMany(false);
				}}
			/>

			<ConfirmDialog
				open={removing !== null}
				onOpenChange={(open) => !open && setRemoving(null)}
				title="Delete this post?"
				description="Its revisions go with it. Only possible while nobody has a link to it."
				action="Delete"
				onConfirm={() => {
					if (removing) remove.mutate({ ids: [removing] });
					setRemoving(null);
				}}
			/>
		</Page>
	);
}
