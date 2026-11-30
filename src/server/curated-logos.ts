import curated from "@/data/curated-logos.json";
import { organizationKey } from "@/lib/organization-key";
import type { OrganizationKind } from "@/lib/organization-kind";

export type CuratedLogo = {
	name: string;
	kind: OrganizationKind;
	domain?: string;
	original?: string;
};

export const curatedKey = (kind: OrganizationKind, name: string) =>
	`${kind}:${organizationKey(name)}`;

export const CURATED = new Map(
	Object.entries(curated as Record<string, CuratedLogo>),
);

export function curatedFor(
	row: {
		name: string;
		aliases: string[];
		kind: OrganizationKind;
		domain: string | null;
	},
	registry: ReadonlyMap<string, CuratedLogo> = CURATED,
): CuratedLogo | null {
	for (const name of [row.name, ...row.aliases]) {
		const entry = registry.get(curatedKey(row.kind, name));
		if (entry && (!entry.domain || !row.domain || entry.domain === row.domain))
			return entry;
	}
	return null;
}
