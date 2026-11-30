import { LinkDrawer } from "@/components/admin/link-drawer";
import {
	type Column,
	ListHead,
	ListRow,
	ListSkeleton,
	useColumns,
} from "@/components/admin/list";
import {
	Empty,
	ListTable,
	Mono,
	PageScroll,
	TableFoot,
	Tinted,
} from "@/components/admin/primitives";
import { RowMenu } from "@/components/admin/row-menu";
import { useSearchState } from "@/components/admin/search-state";
import { ConfirmButton, ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { TableBody } from "@/components/ui/table";
import { copyText } from "@/lib/clipboard";
import { formatMonthDayTime } from "@/lib/format";
import { trackedUrl } from "@/lib/post-state";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import { createFileRoute } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { Copy, History, Link2Off, Mail, UserRound } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

export const Route = createFileRoute("/admin/writing/$id/recipients")({
	validateSearch: z.object({ link: z.string().optional() }),
	component: Recipients,
});

function draftFor(email: string, title: string, ref: string) {
	return `mailto:${email}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${trackedUrl(ref)}\n`)}`;
}

type Row = inferRouterOutputs<AppRouter>["posts"]["byId"]["recipients"][number];

const columnsFor = (act: {
	draft: (email: string, ref: string) => void;
	copy: (ref: string) => void;
	revoke: (id: string) => void;
}): Column<Row>[] => [
	{
		id: "person",
		head: "Person",
		skeleton: "lines",
		cell: (row) => (
			<>
				<div className="truncate">
					{row.contactName || row.contactEmail || "Unnamed"}
				</div>
				{row.contactName && row.contactEmail && (
					<Mono className="mt-0.5 block truncate text-[12px]">
						{row.contactEmail}
					</Mono>
				)}
			</>
		),
	},
	{
		id: "link",
		head: "Link",
		width: 140,
		skeleton: "mono",
		cell: (row) => <Mono className="text-[12.5px]">{row.ref}</Mono>,
	},
	{
		id: "opens",
		head: "Opens",
		width: 90,
		cellClassName: "tabular-nums",
		skeleton: "number",
		cell: (row) => row.clicks,
	},
	{
		id: "firstOpen",
		head: "First open",
		width: 160,
		className: "hidden md:table-cell",
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "date",
		cell: (row) => formatMonthDayTime(row.firstClickAt),
	},
	{
		id: "actions",
		head: "",
		width: 130,
		cellClassName: "text-right",
		skeleton: "none",
		cell: (row) =>
			row.revokedAt ? (
				<Tinted tone="neutral" className="text-[12.5px]">
					revoked
				</Tinted>
			) : (
				<div
					className="flex items-center justify-end gap-0.5"
					onClick={(e) => e.stopPropagation()}
					onKeyDown={(e) => e.stopPropagation()}
				>
					{row.contactEmail && (
						<Button
							variant="icon"
							size="icon-xs"
							title="Open in Mail"
							onClick={() =>
								row.contactEmail && act.draft(row.contactEmail, row.ref)
							}
						>
							<Mail />
							<span className="sr-only">Open in Mail</span>
						</Button>
					)}
					<Button
						variant="icon"
						size="icon-xs"
						title="Copy link"
						onClick={() => act.copy(row.ref)}
					>
						<Copy />
						<span className="sr-only">Copy link</span>
					</Button>
					<ConfirmButton
						title="Revoke this link?"
						description="It answers 404 from then on, the same as a link that never existed. Their past opens are kept."
						action="Revoke"
						onConfirm={() => act.revoke(row.id)}
					>
						<Button variant="icon" size="icon-xs" title="Revoke link">
							<Link2Off />
							<span className="sr-only">Revoke link</span>
						</Button>
					</ConfirmButton>
				</div>
			),
	},
];

function Recipients() {
	const { id } = Route.useParams();
	const utils = trpc.useUtils();
	const detail = trpc.posts.byId.useQuery({ id });
	const drawer = useSearchState(Route.useSearch()).drawer("link");
	const [revoking, setRevoking] = useState<string | null>(null);

	const revoke = trpc.links.revoke.useMutation({
		onSuccess: async () => {
			await utils.posts.byId.invalidate({ id });
			toast.success("Revoked.");
		},
	});

	const title = detail.data?.post.name ?? "";
	const rows = detail.data?.recipients ?? [];
	const opened = rows.filter((row) => row.clicks > 0).length;

	const copyLink = (ref: string) => copyText(trackedUrl(ref));

	function openDraft(email: string, ref: string) {
		window.location.href = draftFor(email, title, ref);
	}

	const columns = columnsFor({
		draft: openDraft,
		copy: copyLink,
		revoke: (link) => revoke.mutate({ id: link }),
	});
	const cols = useColumns("recipients", columns);

	return (
		<>
			<PageScroll>
				<ListTable>
					<ListHead columns={columns} cols={cols} />
					<TableBody>
						{detail.isLoading && <ListSkeleton columns={columns} rows={6} />}
						{rows.map((row) => {
							const live = !row.revokedAt;
							return (
								<RowMenu
									key={row.id}
									actions={[
										{
											label: "History",
											icon: History,
											onSelect: () => drawer.open(row.id),
										},
										{
											label: "Open in Mail",
											icon: Mail,
											disabled: !live || !row.contactEmail,
											onSelect: () =>
												row.contactEmail &&
												openDraft(row.contactEmail, row.ref),
										},
										{
											label: "Copy link",
											icon: Copy,
											disabled: !live,
											onSelect: () => copyLink(row.ref),
										},
										{
											label: "Open contact",
											icon: UserRound,
											onSelect: () =>
												window.location.assign(
													`/admin/contacts?contact=${row.contactId}`,
												),
										},
										"separator",
										{
											label: "Revoke link",
											icon: Link2Off,
											disabled: !live,
											onSelect: () => setRevoking(row.id),
										},
									]}
								>
									<ListRow
										row={row}
										columns={columns}
										className={live ? undefined : "opacity-55"}
										onClick={() => drawer.open(row.id)}
									/>
								</RowMenu>
							);
						})}
					</TableBody>
				</ListTable>

				{!detail.isLoading && rows.length === 0 && <Empty>Nobody yet.</Empty>}
			</PageScroll>

			<TableFoot shown={rows.length} total={rows.length} noun="recipients">
				<span>{opened} opened</span>
			</TableFoot>

			{drawer.value && (
				<LinkDrawer id={drawer.value} postId={id} onClose={drawer.close} />
			)}

			<ConfirmDialog
				open={revoking !== null}
				onOpenChange={(open) => !open && setRevoking(null)}
				title="Revoke this link?"
				description="It answers 404 from then on, the same as a link that never existed. Their past opens are kept."
				action="Revoke"
				onConfirm={() => {
					if (revoking) revoke.mutate({ id: revoking });
					setRevoking(null);
				}}
			/>
		</>
	);
}
