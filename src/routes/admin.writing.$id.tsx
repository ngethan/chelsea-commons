import {
	AutosaveContext,
	useAutosave,
} from "@/components/admin/editor/autosave";
import { PostSettings } from "@/components/admin/editor/post-settings";
import { FilterTabs, Page, PageHead } from "@/components/admin/primitives";
import { RecipientsPicker } from "@/components/admin/recipients-picker";
import { useSearchState } from "@/components/admin/search-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { copyText } from "@/lib/clipboard";
import { trackedUrl } from "@/lib/post-state";
import { toast } from "@/lib/toast";
import { trpc } from "@/trpc/client";
import {
	Outlet,
	createFileRoute,
	useNavigate,
	useRouterState,
} from "@tanstack/react-router";
import { Eye, Plus } from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/admin/writing/$id")({
	validateSearch: z.object({
		sheet: z.enum(["settings"]).optional(),
		pick: z.enum(["people"]).optional(),
	}),
	component: PostPage,
});

function PostPage() {
	const { id } = Route.useParams();
	const navigate = useNavigate();
	const utils = trpc.useUtils();
	const { drawer } = useSearchState(Route.useSearch());
	const sheet = drawer("sheet");
	const pick = drawer("pick");
	const detail = trpc.posts.byId.useQuery({ id });

	const path = useRouterState({ select: (s) => s.location.pathname });
	const tab = path.endsWith("/recipients") ? "recipients" : "write";

	const post = detail.data?.post;
	const recipients = detail.data?.recipients ?? [];

	const cached = utils.posts.list.getData()?.find((row) => row.id === id);
	const known = post ?? cached;
	const published = known?.status === "published";
	const isLetter = known?.kind === "letter";
	const recipientCount = post ? recipients.length : (cached?.recipients ?? 0);

	function copyAll() {
		const lines = recipients
			.filter((row) => !row.revokedAt)
			.map((row) => `${row.contactEmail ?? ""}\t${trackedUrl(row.ref)}`);
		void copyText(lines.join("\n"), `${lines.length} copied, one per line.`);
	}

	const refresh = () =>
		Promise.all([
			utils.posts.byId.invalidate({ id }),
			utils.posts.list.invalidate(),
		]);

	const autosave = useAutosave(async (pending) => {
		await utils.client.posts.update.mutate(pending).catch((err) => {
			toast.error(err.message);
			throw err;
		});
		utils.posts.list.invalidate();
	});

	const save = trpc.posts.update.useMutation({
		onSuccess: refresh,
	});

	const publish = trpc.posts.publish.useMutation({
		onSuccess: async ({ published }) => {
			await refresh();
			if (published) toast.success("Published.");
			else toast.error("It was already published.");
		},
	});

	const unpublish = trpc.posts.unpublish.useMutation({
		onSuccess: async () => {
			await refresh();
			toast.success("Back to a draft.");
		},
	});

	const remove = trpc.posts.remove.useMutation({
		onSuccess: async ({ kept }) => {
			if (kept.length > 0) {
				toast.error("This has been sent. Revoke its links first.");
				return;
			}
			await utils.posts.list.invalidate();
			toast.success("Deleted.");
			navigate({ to: "/admin/writing" });
		},
	});

	async function publishNow() {
		await autosave.flush().catch(() => {});
		if (autosave.isSaved()) publish.mutate({ ids: [id] });
	}

	async function preview() {
		const tab = window.open("about:blank", "_blank");
		await autosave.flush().catch(() => {});
		if (tab) tab.location.href = `/admin/writing/${id}/preview`;
	}

	return (
		<Page>
			<AutosaveContext.Provider value={autosave}>
				<PageHead
					loading={!known}
					title={known?.name || "Untitled"}
					crumbs={[
						{ label: "Writing", to: "/admin/writing" },
						{ label: known?.slug ?? "" },
					]}
					actions={
						!known ? undefined : (
							<>
								<Button variant="outline" onClick={preview}>
									<Eye />
									Preview
								</Button>
								<Button
									variant="outline"
									onClick={() => sheet.open("settings")}
								>
									Settings
								</Button>
								{published ? (
									<Button
										variant="outline"
										onClick={() => unpublish.mutate({ ids: [id] })}
										disabled={unpublish.isPending}
									>
										Unpublish
									</Button>
								) : (
									<Button onClick={publishNow} disabled={publish.isPending}>
										Publish
									</Button>
								)}
							</>
						)
					}
					toolbar={
						!known ? (
							<div className="flex items-center gap-1.5">
								<Skeleton className="h-7 w-[4.25rem] rounded-full" />
								<Skeleton className="h-7 w-[6.75rem] rounded-full" />
							</div>
						) : isLetter ? (
							<div className="flex w-full items-center justify-between gap-2">
								<FilterTabs
									value={tab}
									onChange={(next) =>
										navigate({
											to:
												next === "recipients"
													? "/admin/writing/$id/recipients"
													: "/admin/writing/$id",
											params: { id },
										})
									}
									options={[
										{ value: "write" as const, label: "Write" },
										{
											value: "recipients" as const,
											label: "Recipients",
											count: recipientCount,
										},
									]}
								/>
								{tab === "recipients" && (
									<div className="flex items-center gap-2">
										<Button
											variant="outline"
											size="xs"
											onClick={copyAll}
											disabled={recipients.length === 0}
										>
											Copy all
										</Button>
										<Button size="xs" onClick={() => pick.open("people")}>
											<Plus />
											Add people
										</Button>
									</div>
								)}
							</div>
						) : undefined
					}
				/>

				<Outlet />
			</AutosaveContext.Provider>

			{pick.value === "people" && post && (
				<RecipientsPicker
					postId={id}
					postName={post.name}
					linkedContactIds={recipients
						.filter((row) => !row.revokedAt)
						.map((row) => row.contactId)}
					onClose={pick.close}
				/>
			)}

			{sheet.value === "settings" && post && (
				<PostSettings
					values={{
						name: post.name,
						slug: post.slug,
						description: post.description ?? "",
						subtitle: post.subtitle ?? "",
						dateLabel: post.dateLabel ?? "",
						kind: post.kind,
						visibility: post.visibility,
					}}
					published={published}
					hasLinks={recipients.length > 0}
					onSave={async (values) => {
						await autosave.flush().catch(() => {});
						save.mutate({
							id,
							name: values.name,
							slug: values.slug,
							description: values.description,
							subtitle: values.subtitle,
							dateLabel: values.dateLabel,
							kind: values.kind,
							visibility: values.visibility,
						});
					}}
					onDelete={() => remove.mutate({ ids: [id] })}
					onClose={sheet.close}
				/>
			)}
		</Page>
	);
}
