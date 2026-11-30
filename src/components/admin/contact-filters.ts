import {
	type FilterDef,
	organizationFilter,
} from "@/components/admin/filter-bar";
import { usePocs } from "@/components/admin/pocs";
import { type LinkedInOutcome, OUTCOME_LABEL } from "@/lib/linkedin-profile";
import { CONTACT_STATUSES, STATUS_LABEL } from "@/lib/status";
import type { ContactQuery } from "@/server/lists";
import { trpc } from "@/trpc/client";
import { Linkedin, Tag, UserRound } from "lucide-react";

export type ContactFilterValues = Required<
	Pick<ContactQuery, "statuses" | "pocs" | "tags" | "orgs" | "linkedin">
>;

export const NO_CONTACT_FILTER: ContactFilterValues = {
	statuses: [],
	pocs: [],
	tags: [],
	orgs: [],
	linkedin: [],
};

export function useContactFilters(
	rows: Parameters<typeof organizationFilter>[0],
	value: ContactFilterValues,
	onChange: (next: ContactFilterValues) => void,
): FilterDef[] {
	const roster = usePocs();
	const tags = trpc.tags.list.useQuery();
	return [
		{
			key: "status",
			label: "Status",
			value: value.statuses,
			onChange: (statuses) => onChange({ ...value, statuses }),
			options: CONTACT_STATUSES.map((s) => ({
				value: s,
				label: STATUS_LABEL[s],
			})),
		},
		{
			key: "poc",
			label: "POC",
			icon: UserRound,
			value: value.pocs,
			onChange: (pocs) => onChange({ ...value, pocs }),
			options: roster.users.map((u) => ({ value: u.id, label: u.name })),
		},
		organizationFilter(rows, value.orgs, (orgs) =>
			onChange({ ...value, orgs }),
		),
		{
			key: "tag",
			label: "Tag",
			icon: Tag,
			value: value.tags,
			onChange: (tags) => onChange({ ...value, tags }),
			options: (tags.data ?? []).map((t) => ({ value: t.name, label: t.name })),
		},
		{
			key: "linkedin",
			label: "LinkedIn",
			icon: Linkedin,
			value: value.linkedin,
			onChange: (linkedin) =>
				onChange({ ...value, linkedin: linkedin as LinkedInOutcome[] }),
			options: [{ value: "not_found", label: OUTCOME_LABEL.not_found }],
		},
	];
}
