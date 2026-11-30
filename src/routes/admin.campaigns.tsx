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
	Page,
	PageHead,
	PageScroll,
	TableFoot,
	Tinted,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { TableBody } from "@/components/ui/table";
import { CAMPAIGN_STATUS_TEXT } from "@/lib/campaign";
import { formatDate } from "@/lib/format";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import {
	Outlet,
	createFileRoute,
	useMatches,
	useNavigate,
} from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";

export const Route = createFileRoute("/admin/campaigns")({
	head: () => ({ meta: [{ title: "Admin | Campaigns" }] }),
	component: Campaigns,
});

function Campaigns() {
	const isDetail = useMatches().some((match) =>
		match.routeId.startsWith("/admin/campaigns/$"),
	);
	if (isDetail) return <Outlet />;
	return <CampaignList />;
}

type Row = inferRouterOutputs<AppRouter>["campaigns"]["list"][number];

const COLUMNS: Column<Row>[] = [
	{
		id: "name",
		head: "Name",
		skeleton: "text",
		cellClassName: "font-medium",
		cell: (row) => row.name,
	},
	{
		id: "subject",
		head: "Subject",
		width: 280,
		className: "hidden md:table-cell",
		cellClassName: "text-muted-foreground",
		skeleton: "text",
		cell: (row) => row.subject || "—",
	},
	{
		id: "status",
		head: "Status",
		width: 110,
		skeleton: "text",
		cell: (row) => {
			const status = CAMPAIGN_STATUS_TEXT[row.status];
			return <Tinted tone={status.tone}>{status.label}</Tinted>;
		},
	},
	{
		id: "recipients",
		head: "Sent to",
		width: 110,
		cellClassName: "tabular-nums",
		skeleton: "number",
		cell: (row) => (row.recipients ? row.delivered : "—"),
	},
	{
		id: "sent",
		head: "Sent",
		width: 130,
		className: "hidden md:table-cell",
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "date",
		cell: (row) => formatDate(row.sentAt),
	},
];

function CampaignList() {
	const navigate = useNavigate();
	const utils = trpc.useUtils();
	const cols = useColumns("campaigns", COLUMNS);
	const list = trpc.campaigns.list.useQuery();
	const rows = list.data ?? [];

	const open = (id: string) =>
		navigate({ to: "/admin/campaigns/$id", params: { id } });

	const create = trpc.campaigns.create.useMutation({
		onSuccess: async (row) => {
			await utils.campaigns.list.invalidate();
			open(row.id);
		},
	});

	return (
		<Page>
			<PageHead
				title="Campaigns"
				actions={
					<Button onClick={() => create.mutate()} disabled={create.isPending}>
						New
					</Button>
				}
			/>
			<PageScroll>
				<ListTable>
					<ListHead columns={COLUMNS} cols={cols} />
					<TableBody>
						{list.isLoading && <ListSkeleton columns={COLUMNS} rows={4} />}
						{rows.map((row) => (
							<ListRow
								key={row.id}
								row={row}
								columns={COLUMNS}
								onClick={() => open(row.id)}
							/>
						))}
					</TableBody>
				</ListTable>
				{!list.isLoading && rows.length === 0 && <Empty>Nothing yet.</Empty>}
			</PageScroll>
			<TableFoot shown={rows.length} total={rows.length} noun="campaigns" />
		</Page>
	);
}
