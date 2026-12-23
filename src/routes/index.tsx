import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { useRef, useState } from "react";
import { Footer } from "../components/Footer";
import {
	LogoMarquee,
	MEMBER_COMPANIES,
	PARTNERS,
} from "../components/LogoMarquee";
import { PhotoOrbit } from "../components/PhotoOrbit";

import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "../components/ui/accordion";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/")({
	head: () => {
		const seo = buildSeoTags({
			title: "Chelsea Commons",
			description:
				"A community of young, ambitious builders, operators, and founders in New York.",
			path: "/",
		});
		return {
			...seo,
			meta: [...seo.meta, { name: "theme-color", content: "#ffffff" }],
			styles: [
				{
					children:
						"html,body{background-color:white!important}#loading-screen{display:none}",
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
			<h2 className="tracking-[-.045em] text-4xl md:text-6xl text-foreground mb-10">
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
	const mark = useRef<SVGSVGElement>(null);
	return (
		<div className="home relative bg-white text-black">
			<header className="absolute top-0 inset-x-0 flex items-center justify-between px-4 md:px-10 py-5 md:py-7 z-10 font-medium">
				<Link
					to="/"
					className="flex items-center gap-2 whitespace-nowrap text-[clamp(14px,4.1vw,18px)] md:text-[23px] tracking-[-.045em]"
				>
					<svg
						ref={mark}
						viewBox="-16 -16 32 32"
						className="size-6 md:size-8"
						aria-hidden="true"
					>
						{[0, 30, 60, 90, 120, 150].map((deg) => (
							<path
								key={deg}
								transform={`rotate(${deg})`}
								stroke="currentColor"
								strokeWidth="3.6"
								d="M0 -16V16"
							/>
						))}
					</svg>
					Chelsea Commons
				</Link>
				<nav className="flex gap-2.5 max-[355px]:gap-1.5 max-[355px]:text-[13px] md:gap-8 items-center text-sm md:text-base tracking-tight">
					<Link className="hover:underline underline-offset-4" to="/about">
						About
					</Link>
					<Link className="hover:underline underline-offset-4" to="/events">
						Events
					</Link>
					<Link
						className="inline-flex items-center gap-1 rounded-full bg-black text-white px-3 max-[355px]:px-2 py-2 md:px-5 md:py-2.5 hover:bg-neutral-700"
						to="/rsvp"
						target="_blank"
						rel="noopener noreferrer"
					>
						RSVP{" "}
						<ArrowUpRight className="hidden min-[380px]:block size-4 md:size-5" />
					</Link>
				</nav>
			</header>
			<main>
				<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
					<PhotoOrbit mark={mark} />
					<h1 className="relative pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
						Ambition
						<br />
						loves<span className="hidden min-[700px]:inline"> </span>
						<br className="min-[700px]:hidden" />
						company
					</h1>
					<span className="orbit-cue absolute bottom-10 left-10 hidden md:block text-sm">
						New York, NY
					</span>
					<a
						href="#community"
						className="orbit-cue absolute bottom-10 right-10 hidden md:flex items-center gap-2 text-sm"
					>
						Scroll <ArrowDown size={16} />
					</a>
				</section>
				<section
					id="community"
					className="px-6 md:px-12 py-24 md:py-40 border-t border-border"
				>
					<p className="max-w-[27em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty">
						A community of young, ambitious builders, operators, and founders in
						New York, born out of a house in Chelsea.{" "}
						<span className="text-neutral-500">
							We host dinners, mixers, and events across the city.
						</span>
					</p>
					<p className="mt-10 text-lg">
						Want to come to an event? Fill out our{" "}
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="underline underline-offset-4"
						>
							interest form
						</Link>
						!
					</p>
				</section>
				<LogoMarquee label="In partnership with" logos={PARTNERS} />
				<section className="bg-black text-white py-14 md:py-24 px-6 md:px-12">
					<Link to="/events" className="group no-underline block">
						<div className="flex items-center justify-between mb-10">
							<h2 className="text-4xl md:text-6xl tracking-[-.045em]">
								Past events
							</h2>
							<span className="inline-flex items-center gap-1 group-hover:underline underline-offset-4">
								See all <ArrowUpRight size={18} />
							</span>
						</div>
						<div className="grid md:grid-cols-2 gap-3">
							<img
								loading="lazy"
								src="/orbit/14.webp"
								alt="Making pasta"
								className="w-full aspect-[3/2] object-cover grayscale"
							/>
							<img
								loading="lazy"
								src="/orbit/10.webp"
								alt="Boat party"
								className="w-full grayscale"
							/>
						</div>
					</Link>
					<p className="mt-8 text-lg">
						Want to host or sponsor an event with us?{" "}
						<a
							href="mailto:hey@chelseacommons.co"
							className="link-static underline underline-offset-4"
						>
							hey@chelseacommons.co
						</a>
					</p>
				</section>
				<LogoMarquee label="Our members work at" logos={MEMBER_COMPANIES} />
				<FAQSection />
			</main>
			<Footer />
		</div>
	);
}
