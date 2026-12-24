const SITE_URL = (
	(import.meta.env.VITE_SITE_URL as string | undefined) ||
	"https://chelseacommons.co"
).replace(/\/$/, "");

/** The line under the headline, and what search results and shared links say. */
export const homeDescription =
	"A community of young, ambitious builders, operators, and founders.";

export const siteConfig = {
	name: "Chelsea Commons",
	shortName: "Chelsea Commons",
	themeColor: "#ffffff",
	url: SITE_URL,
	defaultOgImagePath: "/og.png",
	locale: "en_US",
};

const ensureLeadingSlash = (path: string) =>
	path.startsWith("/") ? path : `/${path}`;

export const buildCanonicalUrl = (path = "/") => {
	const withSlash = ensureLeadingSlash(path);
	const trimmed =
		withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
	return trimmed === "/" ? `${SITE_URL}/` : `${SITE_URL}${trimmed}`;
};

const toAbsoluteUrl = (maybeRelative: string) =>
	/^https?:\/\//i.test(maybeRelative)
		? maybeRelative
		: `${SITE_URL}${ensureLeadingSlash(maybeRelative)}`;

type SeoInput = {
	title: string;
	description: string;
	path?: string;
	imagePath?: string;
	robots?: string;
};

export const buildSeoTags = ({
	title,
	description,
	path = "/",
	imagePath,
	robots = "index, follow",
}: SeoInput) => {
	const canonical = buildCanonicalUrl(path);
	const image = toAbsoluteUrl(imagePath ?? siteConfig.defaultOgImagePath);

	return {
		meta: [
			{ title },
			{
				name: "description",
				content: description,
			},
			{
				name: "robots",
				content: robots,
			},
			{
				name: "keywords",
				content:
					"Chelsea Commons, NYC founders community, NYC builders, startup community New York, young professionals NYC, Chelsea Manhattan, founder events NYC, NYC tech community, summer cohort NYC",
			},
			{
				property: "og:title",
				content: title,
			},
			{
				property: "og:description",
				content: description,
			},
			{
				property: "og:type",
				content: "website",
			},
			{
				property: "og:url",
				content: canonical,
			},
			{
				property: "og:image",
				content: image,
			},
			{
				property: "og:locale",
				content: siteConfig.locale,
			},
			{
				property: "og:site_name",
				content: siteConfig.name,
			},
			{
				name: "twitter:card",
				content: "summary_large_image",
			},
			{
				name: "twitter:title",
				content: title,
			},
			{
				name: "twitter:description",
				content: description,
			},
			{
				name: "twitter:image",
				content: image,
			},
		],
		links: [
			{
				rel: "canonical",
				href: canonical,
			},
			{
				rel: "alternate",
				href: canonical,
				hrefLang: "en",
			},
		],
	};
};
