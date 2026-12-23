import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Footer } from "../components/Footer";
import {
	LogoMarquee,
	MEMBER_COMPANIES,
	PARTNERS,
} from "../components/LogoMarquee";
import { Navbar } from "../components/Navbar";
import { PastEvents } from "../components/PastEvents";
import { ScatterHero } from "../components/ScatterHero";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "../components/ui/accordion";
import { CROWD, WIDTHS, crowdSrc } from "../data/crowd";
import { buildSeoTags } from "../site-config";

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
			links: [
				...seo.links,
				{
					rel: "preload",
					as: "image",
					href: crowdSrc(CROWD[0], WIDTHS[0]),
					fetchpriority: "high",
				},
				{
					rel: "preload",
					as: "font",
					type: "font/woff2",
					href: "/fonts/NeueMontreal-Medium.woff2",
					crossOrigin: "anonymous",
				},
			],
			// The headline has to be readable at once, so no loading screen here.
			styles: [
				{
					children:
						"html,body{background-color:#fff!important}#loading-screen{display:none!important}",
				},
			],
		};
	},
	component: App,
});

const FAQS = [
	{
		question: "What is Chelsea Commons?",
		answer:
			"A community of young, ambitious builders, operators, and founders in New York and San Francisco. It started as twelve people living together in Chelsea, and it's growing into a network that hosts dinners, mixers, and events across both cities.",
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
			"Each summer we bring together a new cohort of residents to live in the house in Chelsea. Batches change year to year, and the community keeps growing as they cycle through. A San Francisco house is opening.",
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
			"New York and San Francisco. The community grew out of a house in Chelsea, Manhattan, and most of our New York events happen nearby. A San Francisco house is opening.",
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
			"Most are at their jobs, internships, or startups during the day. Evenings and weekends are for the community: exploring the city, hosting events, and building together.",
	},
];

function FAQSection() {
	const [openItem, setOpenItem] = useState<string | undefined>(undefined);

	const half = Math.ceil(FAQS.length / 2);
	const leftFaqs = FAQS.slice(0, half);
	const rightFaqs = FAQS.slice(half);

	return (
		<section className="border-border border-t px-5 py-20 md:px-12 md:py-32">
			<h2 className="mb-10 text-[clamp(2.5rem,6vw,5.5rem)] leading-none tracking-[-0.05em] md:mb-16">
				Common questions
			</h2>
			<div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 items-start">
				<div>
					<Accordion
						type="single"
						collapsible
						value={openItem}
						onValueChange={setOpenItem}
						className="w-full"
					>
						{leftFaqs.map((faq, index) => (
							<AccordionItem key={faq.question} value={`item-${index}`}>
								<AccordionTrigger>{faq.question}</AccordionTrigger>
								<AccordionContent>{faq.answer}</AccordionContent>
							</AccordionItem>
						))}
					</Accordion>
				</div>
				<div>
					<Accordion
						type="single"
						collapsible
						value={openItem}
						onValueChange={setOpenItem}
						className="w-full"
					>
						{rightFaqs.map((faq, index) => (
							<AccordionItem key={faq.question} value={`item-${index + half}`}>
								<AccordionTrigger>{faq.question}</AccordionTrigger>
								<AccordionContent>{faq.answer}</AccordionContent>
							</AccordionItem>
						))}
					</Accordion>
				</div>
			</div>
		</section>
	);
}

function App() {
	const heroRef = useRef<HTMLDivElement>(null);
	const [overHero, setOverHero] = useState(true);
	const [open, setOpen] = useState(false);
	const overPhoto = overHero && open;

	useEffect(() => {
		const hero = heroRef.current;
		if (!hero) return;
		const underNav = new IntersectionObserver(
			([entry]) => setOverHero(entry.isIntersecting),
			{ rootMargin: "-32px 0px -90% 0px" },
		);
		underNav.observe(hero);
		return () => underNav.disconnect();
	}, []);

	return (
		<div className="landing relative z-10 bg-background font-sans text-foreground">
			<div
				className={
					overPhoto
						? "landing landing-black contents text-foreground"
						: "contents"
				}
			>
				<Navbar landing={overPhoto ? "clear" : "solid"} />
			</div>

			<main>
				<div ref={heroRef}>
					<ScatterHero onOpen={setOpen} />
				</div>
				<p className="max-w-[26ch] text-balance px-5 py-24 text-[clamp(2rem,4.6vw,4.75rem)] leading-[1.05] tracking-[-0.045em] md:px-12 md:py-44">
					A community of young, ambitious builders, operators, and founders in
					New York and San Francisco, born out of a house in Chelsea. We host
					dinners, mixers, and events across both cities.
				</p>
				<LogoMarquee landing label="In partnership with" logos={PARTNERS} />
				<PastEvents />
				<LogoMarquee
					landing
					label="Our members work at"
					logos={MEMBER_COMPANIES}
				/>
				<FAQSection />
				<Link
					to="/fall2026"
					className="link-static no-underline flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 border-border border-t px-5 py-8 text-lg tracking-[-0.02em] hover:text-muted-foreground md:px-12"
				>
					<span>Chelsea Commons is coming to six cities this fall.</span>
					<span>More info →</span>
				</Link>
			</main>

			<div className="landing landing-black bg-background text-foreground">
				<Footer plain />
			</div>
		</div>
	);
}
