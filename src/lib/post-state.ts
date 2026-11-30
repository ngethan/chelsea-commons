export const POST_STATUSES = ["draft", "published"] as const;
export const POST_VISIBILITIES = ["public", "private"] as const;
export const POST_KINDS = ["post", "letter"] as const;

export type PostStatus = (typeof POST_STATUSES)[number];
export type PostVisibility = (typeof POST_VISIBILITIES)[number];
export type PostKind = (typeof POST_KINDS)[number];

export const POST_KIND_LABEL: Record<PostKind, string> = {
	post: "Post",
	letter: "Letter",
};

export function visibilityFor(
	kind: PostKind,
	chosen: PostVisibility,
): PostVisibility {
	return kind === "letter" ? "private" : chosen;
}

export function slugify(title: string): string {
	return title
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/['’]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80)
		.replace(/-+$/, "");
}

export function trackedUrl(ref: string): string {
	return `${window.location.origin}/u/${ref}`;
}
