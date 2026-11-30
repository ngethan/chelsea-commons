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
import { formatDay } from "@/lib/format";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import {
	Outlet,
	createFileRoute,
	useMatches,
	useNavigate,
} from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";

export const Route = createFileRoute("/admin/events")({
	head: () => ({ meta: [{ title: "Admin | Events" }] }),
	component: Events,
});

function Events() {
	const isDetail = useMatches().some((match) =>
		match.routeId.startsWith("/admin/events/$"),
	);
	if (isDetail) return <Outlet />;
	return <EventList />;
}

type Row = inferRouterOutputs<AppRouter>["events"]["list"][number];

const COLUMNS: Column<Row>[] = [
	{
		id: "name",
		head: "Name",
		skeleton: "text",
		cellClassName: "font-medium",
		cell: (row) => row.name,
	},
	{
		id: "date",
		head: "Date",
		width: 140,
		className: "text-right",
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "date",
		cell: (row) => formatDay(row.date),
	},
	{
		id: "guests",
		head: "Guests",
		width: 110,
		className: "text-right",
		cellClassName: "tabular-nums",
		skeleton: "number",
		cell: (row) => row.guests,
	},
	{
		id: "sheet",
		head: "Sheet",
		width: 130,
		skeleton: "text",
		cell: (row) =>
			row.spreadsheetUrl ? (
				<Tinted tone="success">Published</Tinted>
			) : (
				<span className="text-muted-foreground">Not published</span>
			),
	},
];

function EventList() {
	const navigate = useNavigate();
	const utils = trpc.useUtils();
	const cols = useColumns("events", COLUMNS);
	const list = trpc.events.list.useQuery();
	const rows = list.data ?? [];

	const open = (id: string) =>
		navigate({ to: "/admin/events/$id", params: { id } });

	const create = trpc.events.create.useMutation({
		onSuccess: async (row) => {
			await utils.events.list.invalidate();
			open(row.id);
		},
	});

	return (
		<Page>
			<PageHead
				title="Events"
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
			<TableFoot
				shown={rows.length}
				total={rows.length}
				noun={rows.length === 1 ? "event" : "events"}
			/>
		</Page>
	);
}
