import { H2, Mono } from "@/components/admin/primitives";
import { useUnsavedGuard } from "@/components/admin/unsaved-guard";
import { Button } from "@/components/ui/button";
import {
	FloatingCombobox,
	FloatingSelect,
	FloatingTextarea,
} from "@/components/ui/floating-field";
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
	type ColumnTarget,
	IMPORT_FIELDS,
	type ImportField,
	buildRows,
	chunkByPerson,
	guessMapping,
	parseTable,
} from "@/lib/application-import";
import { type ImportSummary, addSummary } from "@/lib/import-plan";
import { toast } from "@/lib/toast";
import { trpc } from "@/trpc/client";
import { X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

const CHUNK = 100;

const TARGET_OPTIONS: Array<{ value: ColumnTarget; label: string }> = [
	...(Object.keys(IMPORT_FIELDS) as ImportField[]).map((value) => ({
		value,
		label: IMPORT_FIELDS[value].label,
	})),
	{ value: "answer", label: "Keep as an answer" },
	{ value: "ignore", label: "Ignore" },
];

type Phase =
	| { kind: "edit" }
	| { kind: "running"; dryRun: boolean; done: number }
	| { kind: "checked"; totals: ImportSummary };

export function ImportApplications({ onClose }: { onClose: () => void }) {
	const utils = trpc.useUtils();
	const [program, setProgram] = useState("");
	const [cycle, setCycle] = useState("");
	const [text, setText] = useState("");
	const [fileName, setFileName] = useState<string | null>(null);
	const [overrides, setOverrides] = useState<Record<number, ColumnTarget>>({});
	const [phase, setPhase] = useState<Phase>({ kind: "edit" });
	const fileInput = useRef<HTMLInputElement>(null);
	const send = trpc.applications.import.useMutation({
		meta: { toast: false },
	});
	const cycles = trpc.applications.cycles.useQuery();
	const programs = known(
		cycles.data?.map((c) => c.program),
		program,
	);
	const cycleOptions = known(
		cycles.data
			?.filter((c) => c.program.toLowerCase() === program.toLowerCase())
			.concat(cycles.data)
			.map((c) => c.cycle),
		cycle,
	);

	const table = useMemo(() => parseTable(text), [text]);
	const headers = table[0] ?? [];
	const guessed = useMemo(() => guessMapping(table[0] ?? []), [table]);
	const mapping = useMemo(
		() => guessed.map((target, col) => overrides[col] ?? target),
		[guessed, overrides],
	);
	const { rows, skipped } = useMemo(
		() => buildRows(table, mapping),
		[table, mapping],
	);

	const running = phase.kind === "running";
	const guard = useUnsavedGuard(Boolean(text.trim()), onClose);
	const ready =
		Boolean(program.trim() && cycle.trim()) &&
		mapping.includes("email") &&
		rows.length > 0;

	function load(next: string, name: string | null) {
		setText(next);
		setFileName(name);
		setOverrides({});
		setPhase({ kind: "edit" });
	}

	async function run(dryRun: boolean) {
		const before = phase;
		setPhase({ kind: "running", dryRun, done: 0 });
		const chunks = chunkByPerson(rows, CHUNK);
		let totals: ImportSummary | null = null;
		let done = 0;
		try {
			for (const [i, chunk] of chunks.entries()) {
				const r = await send.mutateAsync({
					program,
					cycle,
					dryRun,
					last: i === chunks.length - 1,
					rows: chunk,
				});
				totals = totals ? addSummary(totals, r) : r;
				done += chunk.length;
				setPhase({ kind: "running", dryRun, done });
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : String(err));
			setPhase(before);
			return;
		}
		if (!totals) return;

		if (dryRun) {
			setPhase({ kind: "checked", totals });
			return;
		}
		await utils.invalidate();
		toast.success(
			`Imported ${rows.length}: ${totals.created} new, ${totals.matched} already on the list.`,
		);
		onClose();
	}

	return (
		<Sheet
			open
			onOpenChange={(open) => !open && !running && guard.requestClose()}
		>
			<SheetContent aria-describedby={undefined}>
				<SheetHeader>
					<SheetTitle>Import applications</SheetTitle>
				</SheetHeader>
				<SheetBody className="flex flex-col gap-10">
					<section className="flex flex-col gap-4">
						<div className="grid grid-cols-2 gap-4">
							<FloatingCombobox
								label="Program"
								value={program || null}
								options={programs}
								disabled={running}
								onChange={(next) => {
									setProgram(next ?? "");
									setPhase({ kind: "edit" });
								}}
								onCreate={(next) => {
									setProgram(next);
									setPhase({ kind: "edit" });
								}}
							/>
							<FloatingCombobox
								label="Cycle"
								value={cycle || null}
								options={cycleOptions}
								disabled={running}
								onChange={(next) => {
									setCycle(next ?? "");
									setPhase({ kind: "edit" });
								}}
								onCreate={(next) => {
									setCycle(next);
									setPhase({ kind: "edit" });
								}}
							/>
						</div>
						{fileName ? (
							<div className="flex h-14 items-center gap-3 border border-border px-3.5">
								<Mono className="truncate text-[13px] text-foreground">
									{fileName}
								</Mono>
								<Button
									variant="icon"
									size="icon-xs"
									className="ml-auto"
									title="Remove"
									disabled={running}
									onClick={() => load("", null)}
								>
									<X />
									<span className="sr-only">Remove</span>
								</Button>
							</div>
						) : (
							<FloatingTextarea
								label="Paste from Sheets"
								rows={6}
								value={text}
								onChange={(e) => load(e.target.value, null)}
							/>
						)}
						<input
							ref={fileInput}
							type="file"
							accept=".csv,.tsv,text/csv,text/tab-separated-values"
							className="hidden"
							onChange={async (e) => {
								const file = e.target.files?.[0];
								e.target.value = "";
								if (file) load(await file.text(), file.name);
							}}
						/>
						{!fileName && (
							<Button
								variant="outline"
								className="self-start"
								onClick={() => fileInput.current?.click()}
							>
								Choose file
							</Button>
						)}
					</section>

					{headers.length > 0 && (
						<section>
							<H2>Columns</H2>
							<div className="grid grid-cols-2 gap-4">
								{headers.map((header, col) => (
									<div key={col} className="flex min-w-0 flex-col gap-1.5">
										<FloatingSelect
											label={header || `Column ${col + 1}`}
											value={mapping[col]}
											options={TARGET_OPTIONS}
											disabled={running}
											onChange={(value) => {
												setOverrides((prev) => ({
													...prev,
													[col]: value as ColumnTarget,
												}));
												setPhase({ kind: "edit" });
											}}
										/>
										<span className="truncate px-0.5 text-[12px] text-muted-foreground">
											{table.slice(1).find((r) => r[col]?.trim())?.[col] ?? ""}
										</span>
									</div>
								))}
							</div>
						</section>
					)}

					{phase.kind === "running" && (
						<section className="flex flex-col gap-2">
							<div className="h-0.5 w-full bg-border">
								<div
									className="h-full bg-foreground transition-[width]"
									style={{ width: `${(phase.done / rows.length) * 100}%` }}
								/>
							</div>
							<span className="text-[12.5px] text-muted-foreground tabular-nums">
								{phase.dryRun ? "Checking" : "Importing"} {phase.done} of{" "}
								{rows.length}
							</span>
						</section>
					)}

					{phase.kind === "checked" && (
						<section>
							<H2>Check</H2>
							<Summary
								lines={[
									["New people", phase.totals.created],
									["Already on the list", phase.totals.matched],
									["Found by LinkedIn, address added", phase.totals.byLinkedin],
									[
										"Address and LinkedIn name two people",
										phase.totals.conflicts,
									],
									["Same person twice in the file", phase.totals.repeats],
									["With empty fields to fill", phase.totals.filled],
									["Experience to add", phase.totals.experiences.added],
									["Experience to date", phase.totals.experiences.dated],
									[
										"Experience to link to a record",
										phase.totals.experiences.linked,
									],
									["Phones unreadable", phase.totals.phones.length],
									["New applications", phase.totals.applications.new],
									[
										"Applications to refresh",
										phase.totals.applications.updated,
									],
									[
										"Applications unchanged",
										phase.totals.applications.unchanged,
									],
									["Companies matched", phase.totals.companies.matched.length],
									[
										"Companies to create",
										phase.totals.companies.created.length,
									],
									["Not a company", phase.totals.companies.nothing],
									[
										"Universities matched",
										phase.totals.universities.matched.length,
									],
									[
										"Universities to create",
										phase.totals.universities.created.length,
									],
									["Not a university", phase.totals.universities.nothing],
									...(phase.totals.companies.unchecked +
										phase.totals.universities.unchecked >
									0
										? ([
												[
													"Not checked, kept as text",
													phase.totals.companies.unchecked +
														phase.totals.universities.unchecked,
												],
											] as Array<[string, number]>)
										: []),
									["Rows skipped", skipped.length],
								]}
							/>
							{phase.totals.phones.length > 0 && (
								<>
									<H2 className="mt-8">Phones kept as unverified</H2>
									<RowList
										rows={phase.totals.phones.map((p) => ({
											row: p.row,
											text: p.value,
										}))}
									/>
								</>
							)}
							{skipped.length > 0 && (
								<>
									<H2 className="mt-8">Rows skipped</H2>
									<RowList
										rows={skipped.map((s) => ({ row: s.row, text: s.reason }))}
									/>
								</>
							)}
						</section>
					)}
				</SheetBody>
				<SheetFooter>
					{phase.kind === "checked" ? (
						<Button disabled={!ready} onClick={() => run(false)}>
							Import
						</Button>
					) : (
						<Button disabled={!ready || running} onClick={() => run(true)}>
							{running ? (phase.dryRun ? "Checking" : "Importing") : "Check"}
						</Button>
					)}
				</SheetFooter>
				{guard.dialog}
			</SheetContent>
		</Sheet>
	);
}

function RowList({ rows }: { rows: Array<{ row: number; text: string }> }) {
	return (
		<div className="border border-border">
			<Table>
				<TableBody>
					{rows.map((r) => (
						<TableRow key={r.row} className="hover:bg-transparent">
							<TableCell className="w-[96px] text-[12.5px] text-muted-foreground tabular-nums">
								Row {r.row}
							</TableCell>
							<TableCell className="truncate text-[13.5px]">{r.text}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

export function Summary({ lines }: { lines: Array<[string, number]> }) {
	return (
		<div className="border border-border">
			<Table>
				<TableBody>
					{lines.map(([label, value]) => (
						<TableRow key={label} className="hover:bg-transparent">
							<TableCell className="text-[13.5px]">{label}</TableCell>
							<TableCell className="w-[96px] text-right text-[13.5px] tabular-nums">
								{value}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

function known(values: string[] | undefined, current: string) {
	const seen = new Map<string, string>();
	for (const v of values ?? [])
		if (!seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v);
	if (current && !seen.has(current.toLowerCase()))
		seen.set(current.toLowerCase(), current);
	return [...seen.values()].map((v) => ({ value: v, label: v }));
}
