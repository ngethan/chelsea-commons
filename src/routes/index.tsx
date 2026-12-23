import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Footer } from "../components/Footer";
import {
	LogoMarquee,
	MEMBER_COMPANIES,
	PARTNERS,
} from "../components/LogoMarquee";
import { LongTable } from "../components/LongTable";

import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "../components/ui/accordion";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/")({
	head: () => ({
		...buildSeoTags({
			title: "Chelsea Commons",
			description:
				"A community of young, ambitious builders, operators, and founders in New York.",
			path: "/",
		}),
		styles: [
			{
				children:
					"html,body{background-color:black!important}#loading-screen{display:none}",
			},
		],
	}),
	component: App,
});

const FAQS = [
	{
		question: "What is Chelsea Commons?",
		answer:
			"A community of young, ambitious builders, operators, and founders in New York. It started as twelve people living together in Chelsea, and it's growing into a network that hosts dinners, mixers, and events across the city.",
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
			"Each summer we bring together a new cohort of residents to live in the house in Chelsea. Batches change year to year, and the community keeps growing as they cycle through.",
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
			"Chelsea, Manhattan. The community grew out of a house in the neighborhood, and most of our events happen nearby.",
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
		<section className="relative px-6 md:px-12 py-16 border-t border-border">
			<h2 className="tracking-tight text-4xl md:text-5xl text-foreground mb-10">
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
	return (
		<div className="summer-home relative z-10 bg-white text-black font-sans">
			<LongTable />
			<main>
				<section id="community" className="px-6 md:px-12 pt-16 pb-24 md:pb-36">
					<p className="max-w-[29em] text-[clamp(2rem,4.3vw,5rem)] leading-[1.06] tracking-[-0.045em] text-balance">
						A community of young, ambitious builders, operators, and founders in
						New York, born out of a house in Chelsea.{" "}
						<span className="text-neutral-500">
							We host dinners, mixers, and events across the city.
						</span>
					</p>
					<div className="flex gap-8 mt-10 text-lg">
						<Link to="/events" className="border-b">
							Past events
						</Link>
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="border-b inline-flex items-center gap-2"
						>
							Interest form <ArrowUpRight size={18} />
						</Link>
					</div>
				</section>
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<LogoMarquee label="Our members work at" logos={MEMBER_COMPANIES} />
				<FAQSection />
			</main>
			<Footer />
		</div>
	);
}
