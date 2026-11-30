import {
	Empty,
	H2,
	SectionSkeleton,
	Tinted,
	panel,
} from "@/components/admin/primitives";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { formatRange } from "@/lib/experience";
import { formatDate } from "@/lib/format";
import { OUTCOME_LABEL } from "@/lib/linkedin-profile";
import { cn } from "@/lib/utils";
import { trpc } from "@/trpc/client";

export function ProfileSnapshots({
	contactId,
	onClose,
}: {
	contactId: string;
	onClose: () => void;
}) {
	const snapshots = trpc.contacts.profiles.useQuery({ id: contactId });
	const rows = snapshots.data ?? [];
	return (
		<Sheet open onOpenChange={(open) => !open && onClose()}>
			<SheetContent
				aria-describedby={undefined}
				onOpenAutoFocus={(e) => e.preventDefault()}
			>
				<SheetHeader>
					<SheetTitle>LinkedIn</SheetTitle>
				</SheetHeader>
				<SheetBody className="flex flex-col gap-10">
					{snapshots.isLoading && <SectionSkeleton rows={4} />}
					{!snapshots.isLoading && rows.length === 0 && (
						<Empty>Nothing yet.</Empty>
					)}
					{rows.map((row) => (
						<section key={row.id}>
							<H2
								right={
									<Tinted
										tone={row.outcome === "found" ? "neutral" : "warning"}
										className="text-[12.5px]"
									>
										{OUTCOME_LABEL[row.outcome]}
									</Tinted>
								}
							>
								{formatDate(row.fetchedAt)}
								{formatDate(row.checkedAt) !== formatDate(row.fetchedAt) &&
									`, checked ${formatDate(row.checkedAt)}`}
							</H2>
							{(["work", "education"] as const).map((kind) => {
								const entries = row.entries.filter((e) => e.kind === kind);
								return entries.length === 0 ? null : (
									<ul
										key={kind}
										className={cn("mt-3 first-of-type:mt-0", panel)}
									>
										{entries.map((entry, index) => (
											<li
												key={`${entry.kind}-${index}`}
												className="flex flex-col gap-0.5 border-b border-border px-4 py-3 last:border-b-0"
											>
												<div className="truncate text-[14px] font-medium">
													{entry.kind === "work"
														? (entry.title ?? entry.name)
														: entry.name}
												</div>
												<div className="truncate text-[13px] text-muted-foreground">
													{[
														entry.kind === "work"
															? entry.title && entry.name
															: entry.title,
														formatRange(entry.startOn, entry.endOn),
													]
														.filter(Boolean)
														.join(" · ")}
												</div>
											</li>
										))}
									</ul>
								);
							})}
						</section>
					))}
				</SheetBody>
			</SheetContent>
		</Sheet>
	);
}
