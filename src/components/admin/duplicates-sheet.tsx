import { PersonAvatar } from "@/components/admin/person-avatar";
import { Empty, Mono } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";
import type { DuplicateReason } from "@/server/duplicates";
import { trpc } from "@/trpc/client";
import { useState } from "react";

const REASON_LABEL: Record<DuplicateReason, string> = {
	linkedin: "Same LinkedIn",
	address: "Same address",
	phone: "Same phone",
	name: "Same name",
	"similar name": "Similar name",
	"similar name, same company": "Similar name, same company",
	"similar name, same university": "Similar name, same university",
};

export function DuplicatesSheet({
	onClose,
	onView,
}: {
	onClose: () => void;
	onView: (id: string) => void;
}) {
	const utils = trpc.useUtils();
	const groups = trpc.contacts.duplicates.useQuery();
	const [dismissing, setDismissing] = useState<string | null>(null);
	const [choosing, setChoosing] = useState<string | null>(null);

	const merge = trpc.contacts.mergeMany.useMutation({
		onSuccess: async (_result, { dropIds }) => {
			await refreshPeople(utils);
			toast.success(
				dropIds.length === 1 ? "Merged." : `Merged ${dropIds.length}.`,
			);
		},
	});
	const dismiss = trpc.contacts.dismissDuplicate.useMutation();

	async function notSame(ids: string[]) {
		setDismissing(ids.join(":"));
		try {
			for (let i = 0; i < ids.length; i++)
				for (let j = i + 1; j < ids.length; j++)
					await dismiss.mutateAsync({ a: ids[i], b: ids[j] });
		} catch {
		} finally {
			await refreshPeople(utils);
			setDismissing(null);
		}
	}

	const keeping = merge.isPending ? merge.variables?.keepId : null;
	const busy = merge.isPending || dismissing !== null;

	const rows = groups.data ?? [];

	return (
		<Sheet open onOpenChange={(open) => !open && onClose()}>
			<SheetContent>
				<SheetHeader>
					<SheetTitle>Possible duplicates</SheetTitle>
					<SheetDescription>
						{rows.length === 0
							? "Nothing to resolve."
							: `${rows.length} ${rows.length === 1 ? "group" : "groups"}`}
					</SheetDescription>
				</SheetHeader>

				<SheetBody className="flex flex-col gap-8">
					{groups.isLoading && <Empty>Loading.</Empty>}
					{!groups.isLoading && rows.length === 0 && (
						<Empty>Nothing to resolve.</Empty>
					)}
					{rows.map((group) => {
						const ids = group.contacts.map((c) => c.id);
						const key = ids.join(":");
						const picking = choosing === key;
						return (
							<section key={key} className="border border-border">
								{picking && (
									<p className="border-b border-border px-3 py-2 text-[13px]">
										Which address should receive mail? The other is kept on the
										same person.
									</p>
								)}
								<Table>
									<TableBody>
										{group.contacts.map((c) => (
											<TableRow key={c.id} className="hover:bg-transparent">
												<TableCell className="w-[64px] pr-0 align-middle">
													<PersonAvatar person={c} size="md" />
												</TableCell>
												<TableCell className="align-middle">
													<button
														type="button"
														onClick={() => onView(c.id)}
														className="cursor-pointer text-left text-[14px] font-medium hover:underline"
													>
														{c.name || c.email || "Unnamed"}
													</button>
													<div className="mt-0.5 flex items-center gap-2 text-[12.5px] text-muted-foreground">
														{c.email && <Mono>{c.email}</Mono>}
														{c.email && (
															<span className="text-muted-foreground/50">
																·
															</span>
														)}
														<span>{formatDate(c.createdAt)}</span>
													</div>
												</TableCell>
												{picking && (
													<TableCell className="w-[110px] align-middle text-right">
														<Button
															variant="outline"
															size="sm"
															disabled={busy}
															onClick={() =>
																merge.mutate({
																	keepId: c.id,
																	dropIds: ids.filter(
																		(other) => other !== c.id,
																	),
																})
															}
														>
															{keeping === c.id ? "Merging" : "This one"}
														</Button>
													</TableCell>
												)}
											</TableRow>
										))}
									</TableBody>
								</Table>
								<div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2">
									<span className="truncate text-[12.5px] text-muted-foreground">
										{group.reasons.map((r) => REASON_LABEL[r]).join(" · ")}
									</span>
									{picking ? (
										<Button
											variant="text"
											size="xs"
											disabled={busy}
											onClick={() => setChoosing(null)}
										>
											Back
										</Button>
									) : (
										<div className="flex shrink-0 items-center gap-1">
											<Button
												variant="text"
												size="xs"
												disabled={busy}
												onClick={() => notSame(ids)}
											>
												Not the same person
											</Button>
											<Button
												variant="outline"
												size="xs"
												disabled={busy}
												onClick={() => setChoosing(key)}
											>
												Same person
											</Button>
										</div>
									)}
								</div>
							</section>
						);
					})}
				</SheetBody>
			</SheetContent>
		</Sheet>
	);
}
