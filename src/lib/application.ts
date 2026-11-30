export const APPLICATION_STAGES = [
	"applied",
	"reviewing",
	"interview",
	"accepted",
	"waitlisted",
	"declined",
	"withdrawn",
] as const;

export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export const APPLICATION_STAGE_LABEL: Record<ApplicationStage, string> = {
	applied: "Applied",
	reviewing: "Reviewing",
	interview: "Interview",
	accepted: "Accepted",
	waitlisted: "Waitlisted",
	declined: "Declined",
	withdrawn: "Withdrawn",
};

export function isApplicationStage(value: string): value is ApplicationStage {
	return (APPLICATION_STAGES as readonly string[]).includes(value);
}

export type Answer = { question: string; answer: string };
