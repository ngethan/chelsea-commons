import { IssueLink } from "@/components/admin/issue-link";
import {
	H2,
	Mono,
	SectionSkeleton,
	Tinted,
	panel,
} from "@/components/admin/primitives";
import { ProfileSnapshots } from "@/components/admin/profile-snapshots";
import { refreshPeople } from "@/components/admin/refresh";
import { Timeline, TimelineItem } from "@/components/admin/timeline";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	FloatingInput,
	FloatingTextarea,
} from "@/components/ui/floating-field";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { copyText } from "@/lib/clipboard";
import { formatDate, formatMonthDayTime } from "@/lib/format";
import { PROFILE_UPDATED } from "@/lib/linkedin-profile";
import { trackedUrl } from "@/lib/post-state";
import { toast } from "@/lib/toast";
import { trpc } from "@/trpc/client";
import { Copy, Link2Off, Plus, X } from "lucide-react";
import { useState } from "react";

const today = () => new Date().toISOString().slice(0, 10);

export function Interactions({ contactId }: { contactId: string }) {
	const utils = trpc.useUtils();
	const logged = trpc.interactions.byContact.useQuery({ contactId });
	const entries = logged.data ?? [];

	const removeLog = trpc.interactions.remove.useMutation({
		onSuccess: async () => {
			await Promise.all([
				utils.interactions.byContact.invalidate({ contactId }),
				refreshPeople(utils),
			]);
		},
	});

	return (
		<section>
			<H2 right={<LogInteraction contactId={contactId} />}>Interactions</H2>
			{logged.isLoading && <SectionSkeleton />}
			{entries.length > 0 && (
				<div className={panel}>
					<Table>
						<TableBody>
							{entries.map((entry) => (
								<TableRow key={entry.id} className="hover:bg-transparent">
									<TableCell className="w-[120px] align-top text-[12.5px] text-muted-foreground tabular-nums">
										{formatDate(entry.occurredAt)}
									</TableCell>
									<TableCell className="align-top">
										{entry.topic && (
											<div className="mb-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
												{entry.topic}
											</div>
										)}
										<div className="whitespace-pre-wrap text-[14px] leading-relaxed">
											{entry.summary}
										</div>
									</TableCell>
									<TableCell className="w-[48px] align-top text-right">
										<ConfirmButton
											title="Remove this entry?"
											description="It comes off their log. The history keeps a note that it was removed."
											action="Remove"
											onConfirm={() => removeLog.mutate({ id: entry.id })}
										>
											<Button variant="icon" size="icon-xs" title="Remove">
												<X />
												<span className="sr-only">Remove</span>
											</Button>
										</ConfirmButton>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
		</section>
	);
}

function LogInteraction({ contactId }: { contactId: string }) {
	const utils = trpc.useUtils();
	const [open, setOpen] = useState(false);
	const [summary, setSummary] = useState("");
	const [topic, setTopic] = useState("");
	const [date, setDate] = useState(today());

	const create = trpc.interactions.create.useMutation({
		onSuccess: async () => {
			await Promise.all([
				utils.interactions.byContact.invalidate({ contactId }),
				refreshPeople(utils),
			]);
			setSummary("");
			setTopic("");
			setDate(today());
			setOpen(false);
		},
	});

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button variant="outline" size="xs">
					<Plus />
					Log
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-[420px] p-4">
				<div className="flex flex-col gap-3">
					<FloatingTextarea
						label="What happened"
						rows={3}
						value={summary}
						onChange={(e) => setSummary(e.target.value)}
						autoFocus
					/>
					<div className="grid grid-cols-2 gap-3">
						<FloatingInput
							label="Topic"
							value={topic}
							onChange={(e) => setTopic(e.target.value)}
						/>
						<FloatingInput
							label="When"
							type="date"
							value={date}
							onChange={(e) => setDate(e.target.value)}
						/>
					</div>
					<div className="flex justify-end">
						<Button
							size="sm"
							disabled={create.isPending || !summary.trim()}
							onClick={() =>
								create.mutate({
									contactId,
									summary,
									topic: topic || null,
									occurredAt: date ? new Date(`${date}T12:00:00`) : undefined,
								})
							}
						>
							{create.isPending ? "Logging" : "Log"}
						</Button>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	);
}

export function Links({ contactId }: { contactId: string }) {
	const utils = trpc.useUtils();
	const links = trpc.links.byContact.useQuery({ contactId });
	const sent = links.data ?? [];

	const revoke = trpc.links.revoke.useMutation({
		onSuccess: async () => {
			await Promise.all([
				utils.links.byContact.invalidate({ contactId }),
				utils.contacts.timeline.invalidate({ id: contactId }),
			]);
			toast.success("Link revoked. It answers 404 now.");
		},
	});

	return (
		<section>
			<H2
				right={
					<IssueLink
						target={{ ids: [contactId] }}
						exclude={sent.map((entry) => entry.postId)}
					>
						<Button variant="outline" size="xs">
							<Plus />
							Add
						</Button>
					</IssueLink>
				}
			>
				Links
			</H2>
			{links.isLoading && <SectionSkeleton />}
			{sent.length > 0 && (
				<div className={panel}>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Update</TableHead>
								<TableHead className="w-[104px]">Ref</TableHead>
								<TableHead className="w-[64px] text-right">Opens</TableHead>
								<TableHead className="w-[72px]" />
							</TableRow>
						</TableHeader>
						<TableBody>
							{sent.map((entry) => (
								<TableRow
									key={entry.id}
									className={entry.revokedAt ? "opacity-55" : ""}
								>
									<TableCell className="truncate text-[14px]">
										{entry.postName}
									</TableCell>
									<TableCell>
										<Mono>{entry.ref}</Mono>
									</TableCell>
									<TableCell className="text-right text-[12px] text-muted-foreground tabular-nums">
										{entry.clicks}
									</TableCell>
									<TableCell className="text-right">
										{entry.revokedAt ? (
											<Tinted tone="neutral" className="text-[12.5px]">
												revoked
											</Tinted>
										) : (
											<div className="flex items-center justify-end gap-0.5">
												<Button
													variant="icon"
													size="icon-xs"
													title="Copy link"
													onClick={() => copyText(trackedUrl(entry.ref))}
												>
													<Copy />
													<span className="sr-only">Copy link</span>
												</Button>
												<ConfirmButton
													title="Revoke this link?"
													description="It will answer 404 from then on, exactly as a link that never existed does. Their past opens are kept."
													action="Revoke"
													onConfirm={() => revoke.mutate({ id: entry.id })}
												>
													<Button
														variant="icon"
														size="icon-xs"
														title="Revoke link"
													>
														<Link2Off />
														<span className="sr-only">Revoke link</span>
													</Button>
												</ConfirmButton>
											</div>
										)}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
		</section>
	);
}

export function History({ contactId }: { contactId: string }) {
	const timeline = trpc.contacts.timeline.useQuery({ id: contactId });
	const history = timeline.data ?? [];
	const [snapshots, setSnapshots] = useState(false);

	return (
		<section>
			<H2>History</H2>
			{timeline.isLoading && <SectionSkeleton rows={3} />}
			{history.length > 0 && (
				<Timeline>
					{history.map((entry, index, all) => (
						<TimelineItem
							key={`${entry.kind}-${entry.at}-${index}`}
							last={index === all.length - 1}
							muted={entry.kind === "click" && entry.automated}
							at={formatMonthDayTime(entry.at)}
							title={
								entry.kind === "click" ? (
									<>
										Opened <span className="italic">{entry.postName}</span>
										{entry.automated && (
											<span className="ml-1.5 text-[11px] text-muted-foreground">
												looks automated
											</span>
										)}
									</>
								) : entry.kind === "interaction" ? (
									(entry.topic ?? "Logged")
								) : entry.field ? (
									<>{entry.field} changed</>
								) : entry.verb === PROFILE_UPDATED ? (
									<button
										type="button"
										className="underline decoration-muted-foreground/50 underline-offset-2 hover:decoration-foreground"
										onClick={() => setSnapshots(true)}
									>
										Profile updated
									</button>
								) : (
									entry.verb
								)
							}
						>
							{entry.kind === "interaction" && entry.summary}
							{entry.kind === "edit" &&
								entry.verb === PROFILE_UPDATED &&
								entry.newValue}
							{entry.kind === "edit" && entry.field && (
								<>
									{entry.oldValue || "empty"} to {entry.newValue || "empty"}
									{entry.actorName ? `, by ${entry.actorName}` : ""}
								</>
							)}
						</TimelineItem>
					))}
				</Timeline>
			)}
			{snapshots && (
				<ProfileSnapshots
					contactId={contactId}
					onClose={() => setSnapshots(false)}
				/>
			)}
		</section>
	);
}
