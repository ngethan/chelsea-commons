import { Summary } from "@/components/admin/application-import";
import { H2 } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import {
	ORGANIZATION_KIND_LABEL,
	type OrganizationKind,
} from "@/lib/organization-kind";
import { toast } from "@/lib/toast";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { useState } from "react";

type Plan = inferRouterOutputs<AppRouter>["organizations"]["tidyPlan"];

const SHOWN = 300;

export function TidyOrganizations({
	kind,
	onClose,
}: {
	kind: OrganizationKind;
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const [plan, setPlan] = useState<Plan | null>(null);
	const [logos, setLogos] = useState<{ tried: number; fetched: number } | null>(
		null,
	);
	const check = trpc.organizations.tidyPlan.useMutation({
		onSuccess: setPlan,
	});
	const apply = trpc.organizations.tidyApply.useMutation();
	const fetchLogos = trpc.organizations.fetchLogos.useMutation();
	const busy = check.isPending || apply.isPending || logos !== null;

	async function run() {
		if (!plan) return;
		const done = await apply.mutateAsync({ plan });
		await refreshPeople(utils);
		const total = { tried: 0, fetched: 0 };
		setLogos(total);
		let after: string | null = null;
		try {
			do {
				const page = await fetchLogos.mutateAsync({ after });
				total.tried += page.tried;
				total.fetched += page.fetched;
				setLogos({ ...total });
				after = page.next;
			} while (after);
		} catch {
			setLogos(null);
			setPlan(null);
			return;
		} finally {
			await refreshPeople(utils);
		}
		toast.success(
			`Merged ${done.merged}, renamed ${done.renamed}, linked ${done.linked}, ${total.fetched} logos.`,
		);
		onClose();
	}

	const merges = plan?.groups.filter((g) => g.mergeIds.length > 0) ?? [];
	const lines: Array<[string, number]> = plan
		? [
				["Groups to merge", merges.length],
				[
					"Records folded into another",
					merges.reduce((n, g) => n + g.mergeIds.length, 0),
				],
				["Records renamed", plan.groups.filter((g) => g.renamedFrom).length],
				["Records to make", plan.groups.filter((g) => !g.keepId).length],
				[
					"Spellings to link",
					plan.groups.reduce((n, g) => n + g.texts.length, 0),
				],
				["Domains to fill", plan.groups.filter((g) => g.fillsDomain).length],
				["Not one, to delete", plan.remove.length],
				...(plan.unchecked
					? ([["Names the model did not answer", plan.unchecked]] as Array<
							[string, number]
						>)
					: []),
			]
		: [];

	return (
		<Sheet open onOpenChange={(open) => !open && !busy && onClose()}>
			<SheetContent aria-describedby={undefined}>
				<SheetHeader>
					<SheetTitle>
						Tidy {ORGANIZATION_KIND_LABEL[kind].toLowerCase()}
					</SheetTitle>
				</SheetHeader>
				<SheetBody className="flex flex-col gap-10">
					{plan && (
						<section>
							<H2>Check</H2>
							<Summary lines={lines} />
						</section>
					)}
					{plan && plan.groups.length > 0 && (
						<section>
							<H2>Groups</H2>
							<div className="border border-border">
								<Table>
									<TableBody>
										{plan.groups.slice(0, SHOWN).map((g) => (
											<TableRow
												key={g.keepId ?? `new:${g.name}`}
												className="hover:bg-transparent"
											>
												<TableCell className="w-[38%] truncate text-[13.5px] font-medium">
													{g.name}
												</TableCell>
												<TableCell className="truncate text-[13px] text-muted-foreground">
													{[...g.members, ...g.texts]
														.filter(
															(n, i, all) =>
																n !== g.name && all.indexOf(n) === i,
														)
														.join(", ") || g.domain}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						</section>
					)}
					{plan && plan.remove.length > 0 && (
						<section>
							<H2>Delete</H2>
							<div className="border border-border">
								<Table>
									<TableBody>
										{plan.remove.slice(0, SHOWN).map((r) => (
											<TableRow key={r.id} className="hover:bg-transparent">
												<TableCell className="truncate text-[13.5px]">
													{r.name}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						</section>
					)}
					{logos && (
						<span className="text-[12.5px] text-muted-foreground tabular-nums">
							Logos {logos.fetched} of {logos.tried}
						</span>
					)}
				</SheetBody>
				<SheetFooter>
					{plan ? (
						<ConfirmButton
							title="Apply this plan?"
							description="Merged records cannot be split apart again, and the deleted ones are gone."
							action="Apply"
							onConfirm={run}
						>
							<Button disabled={busy}>{busy ? "Applying" : "Apply"}</Button>
						</ConfirmButton>
					) : (
						<Button disabled={busy} onClick={() => check.mutate({ kind })}>
							{check.isPending ? "Checking" : "Check"}
						</Button>
					)}
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
