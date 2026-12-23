import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { MEMBER_COMPANIES, PARTNERS } from "../components/LogoMarquee";
import { Mark, Reel } from "../components/landing/Reel";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "../components/ui/accordion";
import calendar from "../data/luma-events.generated.json";
import { isUpcoming, useToday } from "../lib/lumaEvents";
import { buildSeoTags } from "../site-config";
import filmCss from "../styles/landing.css?url";

export const Route = createFileRoute("/")({
	head: () => {
		const seo = buildSeoTags({
			title: "Chelsea Commons",
			description:
				"A community of young, ambitious builders, operators, and founders in New York and San Francisco.",
			path: "/",
		});
		return {
			...seo,
			links: [...seo.links, { rel: "stylesheet", href: filmCss }],
			meta: [
				...seo.meta.filter((m) => m.name !== "keywords"),
				{ name: "theme-color", content: "#000000" },
			],
		};
	},
	component: App,
});

const FAQS = [
	{
		question: "What is Chelsea Commons?",
		answer:
			"A community of young, ambitious builders, operators, and founders in New York and San Francisco. It started as twelve people living together in Chelsea. Our San Francisco house is opening. We host dinners, mixers, and events across both cities.",
	},
	{
		question: "Who is it for?",
		answer:
			"People early in their careers who are building something: founders, engineers, operators, investors, and the generally ambitious. If you want to be around people who make things happen, you'll fit in.",
	},
	{
		question: "How do I get involved?",
		answer:
			"Come to an event. We host mixers, dinners, and gatherings throughout the summer. Sign up on our events page.",
	},
	{
		question: "How does the house work?",
		answer:
			"Each summer we bring together a new cohort of residents to live in the house in Chelsea, New York. Our San Francisco house is opening. Batches change year to year, and the community keeps growing as they cycle through.",
	},
	{
		question: "Can I join a future cohort?",
		answer:
			"Yes. We select a new batch of residents ahead of each summer. Reach out at hey@chelseacommons.co or follow us to hear when applications open.",
	},
	{
		question: "Is this a hacker house?",
		answer:
			"Not in the intense, mandatory-events way. There's no forced building or networking, just ambitious people who genuinely want to spend time together and leverage each other's strengths to build something special.",
	},
	{
		question: "Where are you based?",
		answer:
			"New York and San Francisco. The community grew out of a house in Chelsea, and our San Francisco house is opening.",
	},
	{
		question: "Are there organized events?",
		answer:
			"Yes: mixers, speaker dinners, and smaller gatherings throughout the summer. Check the events page for what's coming up.",
	},
	{
		question: "What does it cost?",
		answer:
			"Events are mostly free, just sign up. Residents in each summer cohort pay rent for their room in the house, and we work with partners and sponsors to bring that cost down.",
	},
	{
		question: "What do members do during the day?",
		answer:
			"Most are at their jobs, internships, or startups during the day. Evenings and weekends are for the community: exploring New York and San Francisco, hosting events, and building together.",
	},
];

function Events() {
	const today = useToday();
	const events = calendar.events
		.filter((e) => !isUpcoming(e, today) && e.image)
		.sort((a, b) => b.date.localeCompare(a.date))
		.slice(0, 9);
	return (
		<section className="past">
			<h2>Past events</h2>
			<p>Dinners, mixers, and gatherings across both cities.</p>
			<Link className="more" to="/events">
				See all →
			</Link>
			<div className="posters">
				{events.map((e) => (
					<a key={e.id} href={e.rsvpUrl ?? "/events"}>
						<img src={e.image} alt={e.title} loading="lazy" />
						<time dateTime={e.date}>
							{e.date.slice(5).replace("-", ".")}.{e.date.slice(2, 4)}
						</time>
					</a>
				))}
				<Link to="/rsvp" className="invite">
					<Mark />
					<strong>You (hopefully)</strong>Come to the next one and we'll get you
					in a photo!<u>RSVP →</u>
				</Link>
			</div>
			<p>
				Want to host or sponsor an event with us?{" "}
				<a href="mailto:hey@chelseacommons.co">hey@chelseacommons.co</a>
			</p>
		</section>
	);
}
function Credits({ label, logos }: { label: string; logos: typeof PARTNERS }) {
	return (
		<section className="credits">
			<h2>{label}</h2>
			<div>
				{logos.map((logo) => (
					<a
						key={logo.name}
						href={logo.url}
						target="_blank"
						rel="noopener noreferrer"
					>
						<img loading="lazy" alt={logo.name} src={logo.logo} />
					</a>
				))}
			</div>
		</section>
	);
}
function App() {
	return (
		<div className="landing" id="top">
			<main>
				<Reel />
				<Events />
				<div className="roll">
					<Credits label="In partnership with" logos={PARTNERS} />
					<Link to="/about" className="residents">
						Residents <ArrowUpRight />
					</Link>
					<Credits label="Our members work at" logos={MEMBER_COMPANIES} />
				</div>
				<section className="questions">
					<h2>Common questions</h2>
					<Accordion type="single" collapsible>
						{FAQS.map((faq) => (
							<AccordionItem key={faq.question} value={faq.question}>
								<AccordionTrigger>{faq.question}</AccordionTrigger>
								<AccordionContent>{faq.answer}</AccordionContent>
							</AccordionItem>
						))}
					</Accordion>
				</section>
			</main>
			<footer>
				<Link to="/fall2026">
					Chelsea Commons is coming to six cities this fall. <u>More info</u>
				</Link>
				<a href="#top" aria-label="Back to top">
					<Mark />
				</a>
				<div>Chelsea Commons</div>
				<section>
					<a href="mailto:hey@chelseacommons.co">hey@chelseacommons.co</a>
					<span>New York &amp; San Francisco</span>
					<Link to="/privacy">Privacy</Link>
					<Link to="/terms">Terms</Link>
					<a href="https://www.linkedin.com/company/the-chelsea-commons/">
						LinkedIn
					</a>
				</section>
			</footer>
		</div>
	);
}
