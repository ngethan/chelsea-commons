import type { ExperienceKind } from "@/lib/experience";

export const ORGANIZATION_KINDS = ["company", "university"] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];

export const ORGANIZATION_KIND_LABEL: Record<OrganizationKind, string> = {
	company: "Companies",
	university: "Universities",
};

export const ENTRY_KIND = {
	company: "work",
	university: "education",
} as const satisfies Record<OrganizationKind, ExperienceKind>;

export const KIND_OF_ENTRY = {
	work: "company",
	education: "university",
} as const satisfies Record<ExperienceKind, OrganizationKind>;

export const kindParam = (kind: OrganizationKind) =>
	kind === "company" ? undefined : kind;

export type LogoStyle = "plain" | "tile";
