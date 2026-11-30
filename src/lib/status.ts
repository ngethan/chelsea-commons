export const CONTACT_STATUSES = [
	"prospect",
	"in_conversation",
	"committed",
	"passed",
] as const;

export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const STATUS_LABEL: Record<ContactStatus, string> = {
	prospect: "Prospect",
	in_conversation: "In conversation",
	committed: "Committed",
	passed: "Passed",
};

export function normalizeStatus(
	value: string | null | undefined,
): ContactStatus {
	return CONTACT_STATUSES.includes(value as ContactStatus)
		? (value as ContactStatus)
		: "prospect";
}
