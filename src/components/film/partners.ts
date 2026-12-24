import { type Logo, PARTNERS as SHARED } from "../LogoMarquee";

const LEFT_OUT = [
	"TQ Ventures",
	"Lerer Hippeau",
	"Z Fellows",
	"Pareto Holdings",
];

const ADDED: Logo[] = [
	["Accel", "accel", "https://accel.com"],
	["Deel", "deel", "https://deel.com"],
	["Factory", "factory", "https://factory.ai"],
	["Google", "google", "https://google.com"],
	["Stripe", "stripe", "https://stripe.com"],
].map(([name, file, url]) => ({
	name,
	logo: `/assets/partners/${file}-logo.svg`,
	url,
}));

/** The shared list still feeds /events, so this page's changes live here.
 * Keyed by name, so a partner added to both lists shows once. */
export const PARTNERS = [
	...new Map([...SHARED, ...ADDED].map((p) => [p.name, p])).values(),
]
	.filter((p) => !LEFT_OUT.includes(p.name))
	.sort((a, b) => a.name.localeCompare(b.name));
