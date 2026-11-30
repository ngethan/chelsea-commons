import { LinkedInLink } from "@/components/admin/linkedin-link";
import { OrganizationName } from "@/components/admin/organization-logo";
import { PersonAvatar } from "@/components/admin/person-avatar";
import { Empty, H2, Mono, Tinted, panel } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { StepButtons, useStepKeys } from "@/components/admin/stepper";
import type { Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FloatingSelect } from "@/components/ui/floating-field";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
	APPLICATION_STAGES,
	APPLICATION_STAGE_LABEL,
	type Answer,
	type ApplicationStage,
} from "@/lib/application";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { UserRound } from "lucide-react";
import { useEffect } from "react";

export type ReviewRow =
	inferRouterOutputs<AppRouter>["applications"]["review"]["rows"][number];

export const STAGE_OPTIONS = APPLICATION_STAGES.map((value) => ({
	value,
	label: APPLICATION_STAGE_LABEL[value],
}));

const STAGE_TONE: Record<ApplicationStage, Tone | null> = {
	applied: "neutral",
	reviewing: null,
	interview: "primary",
	accepted: "success",
	waitlisted: "warning",
	declined: "neutral",
	withdrawn: "neutral",
};

export function StageText({ stage }: { stage: ApplicationStage }) {
	const tone = STAGE_TONE[stage];
	const label = APPLICATION_STAGE_LABEL[stage];
	return tone ? <Tinted tone={tone}>{label}</Tinted> : <span>{label}</span>;
}

export function StageSelect({
	stage,
	disabled,
	onChange,
	className = "w-[180px]",
}: {
	stage: ApplicationStage;
	disabled?: boolean;
	onChange: (stage: ApplicationStage) => void;
	className?: string;
}) {
	return (
		<FloatingSelect
			label="Stage"
			className={className}
			value={stage}
			options={STAGE_OPTIONS}
			disabled={disabled}
			onChange={(value) => onChange(value as ApplicationStage)}
		/>
	);
}

export function AnswerList({
	answers,
	className,
}: {
	answers: Answer[];
	className?: string;
}) {
	return (
		<dl className={cn("flex flex-col gap-4", className)}>
			{answers.map(({ question, answer }) => (
				<div key={question}>
					<dt className="text-[12.5px] text-muted-foreground">{question}</dt>
					<dd className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed">
						{answer}
					</dd>
				</div>
			))}
		</dl>
	);
}

export function Applications({ contactId }: { contactId: string }) {
	const utils = trpc.useUtils();
	const list = trpc.applications.byContact.useQuery({ contactId });
	const setStage = trpc.applications.setStages.useMutation({
		onSuccess: () => refreshPeople(utils),
	});

	if (!list.data?.length) return null;

	return (
		<section>
			<H2>Applications</H2>
			<div className="flex flex-col gap-4">
				{list.data.map((app) => {
					const answers = app.answers;
					return (
						<article key={app.id} className={panel}>
							<div className="flex items-center gap-4 px-4 py-3">
								<div className="min-w-0 flex-1">
									<div className="truncate font-medium text-[14px]">
										{app.program}, {app.cycle}
									</div>
									{app.submittedAt && (
										<div className="mt-0.5 text-[12.5px] text-muted-foreground tabular-nums">
											Submitted {formatDate(app.submittedAt)}
										</div>
									)}
								</div>
								<StageSelect
									stage={app.stage}
									disabled={setStage.isPending}
									onChange={(stage) =>
										setStage.mutate({ target: { ids: [app.id] }, stage })
									}
								/>
							</div>
							{answers.length > 0 && (
								<AnswerList
									answers={answers}
									className="border-t border-border px-4 py-4"
								/>
							)}
						</article>
					);
				})}
			</div>
		</section>
	);
}

export function ApplicationSheet({
	row,
	prev,
	next,
	onGo,
	onRecord,
	onStage,
	onClose,
}: {
	row: ReviewRow;
	prev: ReviewRow | undefined;
	next: ReviewRow | undefined;
	onGo: (row: ReviewRow) => void;
	onRecord: () => void;
	onStage: (stage: ApplicationStage) => void;
	onClose: () => void;
}) {
	const utils = trpc.useUtils();
	const sent = trpc.applications.byContact.useQuery({
		contactId: row.contactId,
	});
	const app = sent.data?.find((a) => a.id === row.id);

	useEffect(() => {
		if (next)
			void utils.applications.byContact.prefetch({ contactId: next.contactId });
	}, [next, utils]);

	useStepKeys(prev, next, onGo);

	const company = row.organizationName ?? row.company;
	const parts = [
		(row.universityName ?? row.university) && (
			<OrganizationName
				key="university"
				id={row.universityId}
				kind="university"
				name={row.universityName}
				logo={
					row.universityLogo
						? { url: row.universityLogo, style: row.universityLogoStyle }
						: undefined
				}
				text={row.university}
			/>
		),
		(company || row.title) && (
			<span key="going" className="flex items-center">
				{company && (
					<OrganizationName
						id={row.organizationId}
						kind="company"
						name={row.organizationName}
						logo={
							row.organizationLogo
								? {
										url: row.organizationLogo,
										style: row.organizationLogoStyle,
									}
								: undefined
						}
						text={row.company}
					/>
				)}
				{company && row.title && ", "}
				{row.title}
			</span>
		),
	].filter(Boolean);

	return (
		<Sheet open onOpenChange={(open) => !open && onClose()}>
			<SheetContent>
				<SheetHeader className="flex-row items-center gap-4">
					<PersonAvatar person={{ ...row, id: row.contactId }} size="xl" zoom />
					<div className="flex min-w-0 flex-col gap-1.5">
						<div className="flex min-w-0 items-center gap-2 pr-10">
							<SheetTitle className="truncate pr-0">
								{row.name || row.email || "Applicant"}
							</SheetTitle>
							<LinkedInLink url={row.linkedinUrl} />
						</div>
						<SheetDescription className="flex flex-wrap items-center gap-2">
							{parts.map((part, i) => (
								<span key={i} className="flex items-center gap-2">
									{i > 0 && <span className="text-muted-foreground/50">·</span>}
									{part}
								</span>
							))}
							{row.email && (
								<>
									{parts.length > 0 && (
										<span className="text-muted-foreground/50">·</span>
									)}
									<Mono className="text-[13px]">{row.email}</Mono>
								</>
							)}
						</SheetDescription>
					</div>
				</SheetHeader>
				<SheetBody key={row.id} className="flex flex-col gap-10">
					<div className="grid grid-cols-2 gap-4">
						<StageSelect className="" stage={row.stage} onChange={onStage} />
						<div className="flex h-14 items-center text-[13px] text-muted-foreground tabular-nums">
							{row.submittedAt && `Submitted ${formatDate(row.submittedAt)}`}
						</div>
					</div>
					<section>
						<H2>Answers</H2>
						{!app ? (
							sent.isLoading ? (
								<div className="flex flex-col gap-6">
									{[0, 1, 2].map((i) => (
										<div key={i} className="flex flex-col gap-2">
											<Skeleton className="h-3 w-48" />
											<Skeleton className="h-4 w-full" />
											<Skeleton className="h-4 w-2/3" />
										</div>
									))}
								</div>
							) : null
						) : app.answers.length === 0 ? (
							<Empty>No answers.</Empty>
						) : (
							<AnswerList answers={app.answers} className="gap-6" />
						)}
					</section>
				</SheetBody>
				<SheetFooter>
					<Button variant="outline" onClick={onRecord}>
						<UserRound />
						View profile
					</Button>
					<StepButtons prev={prev} next={next} onGo={onGo} primary />
				</SheetFooter>
			</SheetContent>
		</Sheet>
	);
}
