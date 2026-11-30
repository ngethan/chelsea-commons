export const LINKEDIN_PROFILE_PREFIX = "https://www.linkedin.com/in/";

export const isProfileKey = (
	value: string | null | undefined,
): value is string => Boolean(value?.startsWith(LINKEDIN_PROFILE_PREFIX));

export function linkedinProfile(
	text: string | null | undefined,
): string | null {
	const typed = text?.trim();
	if (!typed) return null;
	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `https://${typed}`);
	} catch {
		return null;
	}
	const host = url.hostname.toLowerCase();
	if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
	const slug = url.pathname.match(/^\/in\/([A-Za-z0-9%_-]+)\/?/)?.[1];
	return slug ? `${LINKEDIN_PROFILE_PREFIX}${slug.toLowerCase()}` : null;
}

export function linkedinValue(text: string | null | undefined): string | null {
	const typed = text?.trim();
	if (!typed) return null;
	return linkedinProfile(typed) ?? typed;
}
