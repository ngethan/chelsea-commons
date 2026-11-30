import { Applications } from "@/components/admin/applications";
import {
	ContactFields,
	type Draft,
	draftFrom,
	phoneError,
	toInput,
} from "@/components/admin/contact-fields";
import {
	History,
	Interactions,
	Links,
} from "@/components/admin/contact-sections";
import { ExperienceSection } from "@/components/admin/experience";
import { LinkedInLink } from "@/components/admin/linkedin-link";
import { OrganizationName } from "@/components/admin/organization-logo";
import { PersonAvatar } from "@/components/admin/person-avatar";
import { H2, Mono, StatusText, Tinted } from "@/components/admin/primitives";
import { refreshPeople } from "@/components/admin/refresh";
import { StepButtons, useStepKeys } from "@/components/admin/stepper";
import { TwinsNotice } from "@/components/admin/twins-notice";
import { useUnsavedGuard } from "@/components/admin/unsaved-guard";
import { ConfirmButton } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FloatingTextarea } from "@/components/ui/floating-field";
import {
	Sheet,
	SheetBody,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { useRecordDraft } from "@/hooks/use-record-draft";
import { formatDate } from "@/lib/format";
import { OUTCOME_LABEL } from "@/lib/linkedin-profile";
import { formatPhone } from "@/lib/phone";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { AppRouter } from "@/server/trpc/root";
import { trpc } from "@/trpc/client";
import { useNavigate, useSearch } from "@tanstack/react-router";
import type { inferRouterOutputs } from "@trpc/server";
import { Maximize2, Minimize2, Trash2 } from "lucide-react";
import { useRef } from "react";
import { z } from "zod";

export type ListedContact =
	inferRouterOutputs<AppRouter>["contacts"]["list"]["rows"][number];

export const contactDrawerSearch = {
	contact: z.string().optional(),
	full: z.boolean().optional(),
};

const gutter =
	"px-[max(2rem,calc(50%_-_360px))] @7xl:px-[max(2rem,calc(50%_-_600px))]";
const group = "flex flex-col gap-10 py-8";

export type ContactSteps = {
	prev: string | undefined;
	next: string | undefined;
	onGo: (id: string) => void;
};

export function ContactDrawer({
	id,
	listed,
	onClose,
	steps,
}: {
	id: string;
	listed?: ListedContact;
	onClose: () => void;
	steps?: ContactSteps;
}) {
	const navigate = useNavigate();
	const expanded = useSearch({ strict: false }).full === true;
	const setExpanded = (on: boolean) =>
		navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => ({
				...prev,
				full: on || undefined,
			}),
			replace: true,
		});
	const close = () => {
		if (expanded) void setExpanded(false);
		onClose();
	};
	const requestClose = useRef(close);
	return (
		<Sheet open onOpenChange={(open) => !open && requestClose.current()}>
			<SheetContent
				className={cn("@container", expanded && "max-w-none border-l-0")}
				onOpenAutoFocus={(e) => e.preventDefault()}
			>
				<Button
					variant="icon"
					size="icon-sm"
					className="absolute top-6 right-16"
					title={expanded ? "Exit full screen" : "Full screen"}
					onClick={() => setExpanded(!expanded)}
				>
					{expanded ? <Minimize2 /> : <Maximize2 />}
					<span className="sr-only">
						{expanded ? "Exit full screen" : "Full screen"}
					</span>
				</Button>
				<ContactRecord
					key={id}
					id={id}
					listed={listed}
					onClose={close}
					steps={steps}
					requestClose={requestClose}
				/>
			</SheetContent>
		</Sheet>
	);
}

function ContactRecord({
	id,
	listed,
	onClose,
	steps,
	requestClose,
}: {
	id: string;
	listed?: ListedContact;
	onClose: () => void;
	steps?: ContactSteps;
	requestClose: React.MutableRefObject<() => void>;
}) {
	const utils = trpc.useUtils();
	const navigate = useNavigate();
	const detail = trpc.contacts.byId.useQuery({ id });

	const full = detail.data?.contact;
	const { draft, setDraft, dirty, changed, saved } = useRecordDraft<Draft>(
		full && draftFrom(full),
		listed && draftFrom({ ...listed, notes: null }),
	);
	const guard = useUnsavedGuard(dirty, onClose);
	requestClose.current = guard.requestClose;
	const go = (to: string) => guard.requestThen(() => steps?.onGo(to));
	useStepKeys(steps?.prev, steps?.next, go);

	const save = trpc.contacts.update.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Saved.");
		},
	});

	const remove = trpc.contacts.remove.useMutation({
		onSuccess: async () => {
			await refreshPeople(utils);
			toast.success("Deleted.");
			onClose();
		},
	});

	const phoneBad =
		changed.includes("phone") && Boolean(draft && phoneError(draft.phone));

	function submit() {
		if (!draft || phoneBad) return;
		const sent = draft;
		const input = toInput(sent);
		save.mutate(
			{
				id,
				...(Object.fromEntries(
					changed.map((key) => [key, input[key]]),
				) as Partial<typeof input>),
			},
			{ onSuccess: () => saved(sent) },
		);
	}

	const row = full ?? listed ?? null;
	const company = detail.data
		? detail.data.organization
		: listed && {
				name: listed.organizationName,
				logoUrl: listed.organizationLogo,
				logoStyle: listed.organizationLogoStyle,
			};
	const university = detail.data?.university;
	const hasCompany = Boolean(company?.name || row?.company);
	const hasUniversity = Boolean(university || row?.university);
	const dot = <span className="text-muted-foreground/50">·</span>;

	return (
		<>
			<SheetHeader className={cn("flex-row items-center gap-4", gutter)}>
				{row && <PersonAvatar person={row} size="xl" zoom />}
				<div className="flex min-w-0 flex-col gap-1.5">
					<div className="flex min-w-0 items-center gap-2 pr-16">
						<SheetTitle className="truncate pr-0">
							{row?.name || row?.email || "Contact"}
						</SheetTitle>
						<LinkedInLink url={row?.linkedinUrl} />
						{full?.linkedinOutcome === "not_found" && (
							<Tinted tone="warning" className="shrink-0 text-[13px]">
								{OUTCOME_LABEL.not_found}
							</Tinted>
						)}
					</div>
					<SheetDescription asChild>
						<div className="flex flex-col gap-1">
							{row && (row.title || hasCompany || hasUniversity) && (
								<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-foreground/90">
									{(row.title || hasCompany) && (
										<span className="flex min-w-0 items-center gap-1.5">
											{row.title && <span>{row.title}</span>}
											{row.title && hasCompany && (
												<span className="text-muted-foreground">at</span>
											)}
											{hasCompany && (
												<OrganizationName
													id={row.organizationId}
													kind="company"
													name={company?.name}
													logo={
														company?.logoUrl
															? {
																	url: company.logoUrl,
																	style: company.logoStyle,
																}
															: undefined
													}
													text={row.company}
												/>
											)}
										</span>
									)}
									{(row.title || hasCompany) && hasUniversity && dot}
									{hasUniversity && (
										<OrganizationName
											id={university?.id}
											kind="university"
											name={university?.name}
											logo={
												university?.logoUrl
													? {
															url: university.logoUrl,
															style: university.logoStyle,
														}
													: undefined
											}
											text={row.university}
										/>
									)}
								</div>
							)}
							<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
								{row ? (
									<>
										<StatusText status={row.status} />
										{full?.unsubscribedAt && (
											<>
												{dot}
												<span>
													Unsubscribed {formatDate(full.unsubscribedAt)}
												</span>
											</>
										)}
										{row.email && (
											<>
												{dot}
												<Mono className="text-[13px]">{row.email}</Mono>
											</>
										)}
										{full?.alternateEmails.map((alt) => (
											<span key={alt} className="flex items-center gap-2">
												{dot}
												<Mono className="text-[13px] text-muted-foreground">
													{alt}
												</Mono>
											</span>
										))}
										{row.phone ? (
											<>
												{dot}
												<span className="tabular-nums">
													{formatPhone(row.phone)}
												</span>
											</>
										) : (
											row.phoneUnverified && (
												<>
													{dot}
													<span>
														{row.phoneUnverified}{" "}
														<Tinted tone="warning">unverified</Tinted>
													</span>
												</>
											)
										)}
									</>
								) : (
									"Loading"
								)}
							</div>
						</div>
					</SheetDescription>
				</div>
			</SheetHeader>

			<SheetBody
				className={cn(
					"flex flex-col divide-y divide-border py-0",
					"@7xl:grid @7xl:grid-cols-2 @7xl:grid-rows-[auto_1fr] @7xl:gap-x-16 @7xl:divide-y-0",
					gutter,
				)}
			>
				<div className={group}>
					<ExperienceSection contactId={id} kind="work" />
					<ExperienceSection contactId={id} kind="education" />
					<Applications contactId={id} />
				</div>

				<div
					className={cn(
						group,
						"@7xl:col-start-2 @7xl:row-span-2 @7xl:row-start-1",
					)}
				>
					<Interactions contactId={id} />
					<Links contactId={id} />
					<History contactId={id} />
				</div>

				{draft && (
					<section
						className={cn(group, "gap-4 @7xl:col-start-1 @7xl:border-t")}
					>
						<H2 className="mb-0">Details</H2>
						<ContactFields draft={draft} onChange={setDraft} />
						<FloatingTextarea
							label="Notes"
							value={draft.notes}
							onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
						/>
						{row && (
							<TwinsNotice
								name={row.name ?? ""}
								email={row.email ?? ""}
								linkedinUrl={row.linkedinUrl ?? ""}
								exceptId={id}
								onView={(twinId) =>
									navigate({
										to: "/admin/contacts",
										search: { contact: twinId },
									})
								}
							/>
						)}
					</section>
				)}
			</SheetBody>

			<SheetFooter className={gutter}>
				<ConfirmButton
					title="Delete this contact?"
					description="They come off the list. Their links and everything you know about when they read what is kept, so this can be undone by hand."
					action="Delete"
					onConfirm={() => remove.mutate({ id })}
				>
					<Button variant="outline">
						<Trash2 />
						Delete
					</Button>
				</ConfirmButton>
				{steps && <StepButtons prev={steps.prev} next={steps.next} onGo={go} />}
				<Button
					onClick={submit}
					disabled={save.isPending || !dirty || phoneBad}
				>
					{save.isPending ? "Saving" : "Save"}
				</Button>
			</SheetFooter>

			{guard.dialog}
		</>
	);
}
