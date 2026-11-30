import { useAutosaveContext } from "@/components/admin/editor/autosave";
import { PostEditor } from "@/components/admin/editor/post-editor";
import { PageScroll } from "@/components/admin/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import type { PostDoc } from "@/lib/post-doc";
import { trpc } from "@/trpc/client";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/writing/$id/")({
	component: Write,
});

function Write() {
	const { id } = Route.useParams();
	const utils = trpc.useUtils();
	const detail = trpc.posts.byId.useQuery({ id });
	const autosave = useAutosaveContext();

	function onChange(doc: PostDoc) {
		utils.posts.byId.setData({ id }, (old) =>
			old ? { ...old, post: { ...old.post, doc } } : old,
		);
		autosave.change({ id, doc });
	}

	if (!detail.data) {
		return (
			<PageScroll>
				<div className="mx-auto w-full max-w-[46rem] px-8 py-10">
					{[
						[96, 100, 88, 62],
						[100, 92, 97, 84, 45],
						[91, 100, 76],
					].map((paragraph, p) => (
						<div key={`p-${p}`} className="my-5 first:mt-0">
							{paragraph.map((width, line) => (
								<div
									key={`l-${line}`}
									className="flex h-[1.859rem] items-center"
								>
									<Skeleton
										className="h-[0.85rem]"
										style={{ width: `${width}%` }}
									/>
								</div>
							))}
						</div>
					))}
				</div>
			</PageScroll>
		);
	}

	return (
		<PageScroll>
			<div className="mx-auto w-full max-w-[46rem] px-8 py-10">
				<PostEditor key={id} doc={detail.data.post.doc} onChange={onChange} />
			</div>

			<div className="pointer-events-none fixed right-8 bottom-6 font-mono text-[11px] text-muted-foreground uppercase tracking-[0.14em]">
				{autosave.saved ? "Saved" : "Saving"}
			</div>
		</PageScroll>
	);
}
