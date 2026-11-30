import {
	type Column,
	ListHead,
	ListRow,
	ListSkeleton,
	sortersOf,
	useColumns,
} from "@/components/admin/list";
import { PersonAvatar } from "@/components/admin/person-avatar";
import {
	Empty,
	ListTable,
	Mono,
	Page,
	PageScroll,
	TableFoot,
	Tinted,
} from "@/components/admin/primitives";
import { RowMenu } from "@/components/admin/row-menu";
import { useSearchState } from "@/components/admin/search-state";
import { SettingsHead } from "@/components/admin/settings-head";
import { sortControl, sortRows } from "@/components/admin/sorting";
import { useUnsavedGuard } from "@/components/admin/unsaved-guard";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FloatingInput, FloatingSelect } from "@/components/ui/floating-field";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { copyText } from "@/lib/clipboard";
import { formatDate, formatMonthDay } from "@/lib/format";
import {
	DEFAULT_ROLE,
	ROLE_LABEL,
	type Role,
	assignableRoles,
	canEditPeople,
	isAdmin,
} from "@/lib/roles";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { buildCanonicalUrl } from "@/site-config";
import { trpc } from "@/trpc/client";
import {
	createFileRoute,
	redirect,
	useRouteContext,
} from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { Link, UserRoundCheck, UserRoundX } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

const joinLink = () => `${buildCanonicalUrl("/sign-in")}?mode=create`;

const copyJoinLink = () => copyText(joinLink(), "Link copied.");

function useRoleOptions() {
	const { user } = useRouteContext({ from: "/admin" });
	const mine = user?.role ?? null;
	return {
		mine,
		editor: canEditPeople(mine),
		options: assignableRoles(mine).map((role) => ({
			value: role,
			label: ROLE_LABEL[role],
		})),
	};
}

export const Route = createFileRoute("/admin/settings/users")({
	head: () => ({ meta: [{ title: "Admin | Settings" }] }),
	validateSearch: z.object({
		sheet: z.enum(["invite"]).optional(),
		user: z.string().optional(),
		sort: z.string().optional(),
	}),
	beforeLoad: ({ context }) => {
		if (!isAdmin(context.user?.role)) {
			throw redirect({ to: "/admin/contacts" });
		}
	},
	component: UsersPage,
});

type Row = inferRouterOutputs<AppRouter>["access"]["list"][number];

function State({ row }: { row: Row }) {
	if (row.revokedAt) return <Tinted tone="neutral">Revoked</Tinted>;
	if (row.userId) return <Tinted tone="success">Active</Tinted>;
	return <Tinted tone="neutral">Invited</Tinted>;
}

const COLUMNS: Column<Row>[] = [
	{
		id: "person",
		head: "Person",
		skeleton: "person",
		cell: (row) => (
			<div className="flex items-center gap-2.5">
				<PersonAvatar person={{ ...row, id: row.userId ?? row.id }} size="md" />
				<div className="min-w-0">
					<div className="truncate font-medium">
						{row.name ?? row.email}
						{row.isYou && (
							<span className="ml-1.5 font-normal text-[12px] text-muted-foreground">
								you
							</span>
						)}
					</div>
					{row.name && (
						<Mono className="mt-0.5 block truncate text-[12px]">
							{row.email}
						</Mono>
					)}
				</div>
			</div>
		),
	},
	{
		id: "role",
		head: "Role",
		width: 140,
		skeleton: "text",
		cell: (row) => ROLE_LABEL[row.role],
	},
	{
		id: "state",
		head: "State",
		width: 140,
		skeleton: "text",
		cell: (row) => <State row={row} />,
	},
	{
		id: "added",
		head: "Added",
		width: 140,
		className: "hidden md:table-cell",
		cellClassName: "text-muted-foreground tabular-nums",
		skeleton: "date",
		sort: (row) => row.createdAt,
		cell: (row) => formatMonthDay(row.createdAt),
	},
];

function UsersPage() {
	const search = Route.useSearch();
	const { set, drawer } = useSearchState(search);
	const sheet = drawer("sheet");
	const person = drawer("user");
	const list = trpc.access.list.useQuery();
	const rows = list.data ?? [];
	const sorting = sortControl(search.sort, (sort) => set({ sort }));
	const sorted = sortRows(rows, sorting.sort, sortersOf(COLUMNS));
	const live = rows.filter((row) => !row.revokedAt);
	const admins = live.filter(
		(row) => row.role === "admin" || row.role === "owner",
	);
	const actions = useRosterActions();
	const { editor } = useRoleOptions();
	const cols = useColumns("users", COLUMNS);

	return (
		<Page>
			<SettingsHead
				actions={<Button onClick={() => sheet.open("invite")}>Invite</Button>}
			/>

			<PageScroll>
				<ListTable>
					<ListHead columns={COLUMNS} cols={cols} sorting={sorting} />
					<TableBody>
						{list.isLoading && <ListSkeleton columns={COLUMNS} rows={3} />}
						{sorted.map((row) => (
							<RowMenu
								key={row.id}
								actions={[
									{
										label: "Copy join link",
										icon: Link,
										onSelect: copyJoinLink,
										disabled: Boolean(row.userId) || Boolean(row.revokedAt),
									},
									"separator",
									row.revokedAt
										? {
												label: "Restore",
												icon: UserRoundCheck,
												disabled: !editor,
												onSelect: () => actions.restore.mutate({ id: row.id }),
											}
										: {
												label: "Revoke",
												icon: UserRoundX,
												disabled: !editor || row.isYou,
												onSelect: () => actions.revoke.mutate({ id: row.id }),
											},
								]}
							>
								<ListRow
									row={row}
									columns={COLUMNS}
									className={row.revokedAt ? "opacity-55" : undefined}
									onClick={() => person.open(row.id)}
								/>
							</RowMenu>
						))}
					</TableBody>
				</ListTable>

				{!list.isLoading && rows.length === 0 && <Empty>Nobody yet.</Empty>}
			</PageScroll>

			<TableFoot shown={rows.length} total={rows.length} noun="people">
				<span>{live.length} active</span>
				<span>
					{admins.length} {admins.length === 1 ? "admin" : "admins"}
				</span>
			</TableFoot>

			{sheet.value === "invite" && <InviteSomebody onClose={sheet.close} />}
			{person.value && (
				<PersonSheet
					id={person.value}
					row={rows.find((row) => row.id === person.value)}
					onClose={person.close}
				/>
			)}
		</Page>
	);
}

function useRosterActions() {
	const utils = trpc.useUtils();

	const revoke = trpc.access.revoke.useMutation({
		onSuccess: async () => {
			await utils.access.list.invalidate();
			toast.success("Revoked, and their session is gone.");
		},
	});

	const restore = trpc.access.restore.useMutation({
		onSuccess: async () => {
			await utils.access.list.invalidate();
			toast.success("Restored.");
		},
	});

	return { revoke, restore };
}

function PersonSheet({
	id,
	row,
	onClose,
}: {
	id: string;
	row: Row | undefined;
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const actions = useRosterActions();
	const { editor, options } = useRoleOptions();
	const seed = row?.role ?? DEFAULT_ROLE;
	const [role, setRole] = useState<Role>(seed);
	const dirty = role !== seed;
	const guard = useUnsavedGuard(dirty, onClose);

	const save = trpc.access.setRole.useMutation({
		onSuccess: async (saved) => {
			await utils.access.list.invalidate();
			toast.success(`Now ${ROLE_LABEL[saved.role].toLowerCase()}.`);
			onClose();
		},
	});

	const locked = !editor || !row || row.isYou || Boolean(row.revokedAt);
	const roleOptions = options.some((o) => o.value === seed)
		? options
		: [{ value: seed, label: ROLE_LABEL[seed] }, ...options];

	return (
		<Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
			<SheetContent className="max-w-[520px]">
				<form
					className="flex min-h-0 flex-1 flex-col"
					onSubmit={(e) => {
						e.preventDefault();
						if (dirty && !save.isPending) save.mutate({ id, role });
					}}
				>
					<SheetHeader className="flex-row items-center gap-4">
						{row && (
							<PersonAvatar
								person={{ ...row, id: row.userId ?? row.id }}
								size="xl"
							/>
						)}
						<div className="flex min-w-0 flex-col gap-1.5">
							<SheetTitle className="truncate">
								{row?.name ?? row?.email ?? ""}
							</SheetTitle>
							<SheetDescription className="flex items-center gap-2">
								{row && <State row={row} />}
								{row?.name && (
									<>
										<span className="text-muted-foreground/50">·</span>
										<Mono className="text-[13px]">{row.email}</Mono>
									</>
								)}
							</SheetDescription>
						</div>
					</SheetHeader>
					<SheetBody className="flex flex-col gap-8">
						<FloatingSelect
							label="Role"
							value={role}
							onChange={(value) => setRole(value as Role)}
							options={roleOptions}
							disabled={locked}
						/>
						{row && (
							<div className="border border-border">
								<Table>
									<TableBody>
										<TableRow className="hover:bg-transparent">
											<TableCell className="w-[140px] pl-4 text-muted-foreground">
												State
											</TableCell>
											<TableCell>
												<State row={row} />
											</TableCell>
										</TableRow>
										<TableRow className="hover:bg-transparent">
											<TableCell className="pl-4 text-muted-foreground">
												Added
											</TableCell>
											<TableCell className="tabular-nums">
												{formatDate(row.createdAt)}
											</TableCell>
										</TableRow>
										<TableRow className="hover:bg-transparent">
											<TableCell className="pl-4 text-muted-foreground">
												Signed in
											</TableCell>
											<TableCell className="tabular-nums">
												{row.signedInAt ? formatDate(row.signedInAt) : "Never"}
											</TableCell>
										</TableRow>
										{row.revokedAt && (
											<TableRow className="hover:bg-transparent">
												<TableCell className="pl-4 text-muted-foreground">
													Revoked
												</TableCell>
												<TableCell className="tabular-nums">
													{formatDate(row.revokedAt)}
												</TableCell>
											</TableRow>
										)}
									</TableBody>
								</Table>
							</div>
						)}
					</SheetBody>
					<SheetFooter>
						{row && !row.userId && !row.revokedAt && (
							<Button
								type="button"
								variant="text"
								onClick={copyJoinLink}
								className="mr-auto"
							>
								<Link />
								Copy join link
							</Button>
						)}
						{!editor ? null : row?.revokedAt ? (
							<Button
								type="button"
								variant="outline"
								disabled={actions.restore.isPending}
								onClick={() =>
									actions.restore.mutate({ id: row.id }, { onSuccess: onClose })
								}
							>
								<UserRoundCheck />
								Restore
							</Button>
						) : row && !row.isYou ? (
							<ConfirmButton
								title="Revoke access?"
								description="They stop being able to sign in, and any session they are holding right now ends immediately."
								action="Revoke"
								onConfirm={() =>
									actions.revoke.mutate({ id: row.id }, { onSuccess: onClose })
								}
							>
								<Button
									type="button"
									variant="outline"
									disabled={actions.revoke.isPending}
								>
									<UserRoundX />
									Revoke
								</Button>
							</ConfirmButton>
						) : null}
						{editor && (
							<Button type="submit" disabled={!dirty || save.isPending}>
								{save.isPending ? "Saving" : "Save"}
							</Button>
						)}
					</SheetFooter>
				</form>
				{guard.dialog}
			</SheetContent>
		</Sheet>
	);
}

function InviteSomebody({ onClose }: { onClose: () => void }) {
	const utils = trpc.useUtils();
	const [email, setEmail] = useState("");
	const [role, setRole] = useState<Role>(DEFAULT_ROLE);
	const { options } = useRoleOptions();
	const guard = useUnsavedGuard(Boolean(email), onClose);

	const invite = trpc.access.invite.useMutation({
		onSuccess: async () => {
			await utils.access.list.invalidate();
			toast.success(
				"Invited. They can sign in with Google or make an account.",
				{
					action: { label: "Copy link", onClick: copyJoinLink },
				},
			);
			onClose();
		},
	});

	return (
		<Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
			<SheetContent className="max-w-[520px]" aria-describedby={undefined}>
				<SheetHeader>
					<SheetTitle>Invite somebody</SheetTitle>
				</SheetHeader>
				<form
					className="flex min-h-0 flex-1 flex-col"
					onSubmit={(e) => {
						e.preventDefault();
						if (email.trim() && !invite.isPending)
							invite.mutate({ email, role });
					}}
				>
					<SheetBody className="flex flex-col gap-4">
						<FloatingInput
							label="Email"
							type="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							autoFocus
						/>
						<FloatingSelect
							label="Role"
							value={role}
							onChange={(value) => setRole(value as Role)}
							options={options}
						/>
					</SheetBody>
					<SheetFooter>
						<Button type="submit" disabled={invite.isPending || !email.trim()}>
							{invite.isPending ? "Inviting" : "Invite"}
						</Button>
					</SheetFooter>
				</form>
				{guard.dialog}
			</SheetContent>
		</Sheet>
	);
}
