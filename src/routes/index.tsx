import { Link, createFileRoute } from "@tanstack/react-router";
import { Navbar } from "../components/Navbar";
import { PartnerBench } from "../components/PartnerBench";
import { PastEvents } from "../components/PastEvents";
import { PhotoBench } from "../components/PhotoBench";
import { SqueezeText } from "../components/SqueezeText";
import { TwoCoastsFooter } from "../components/TwoCoastsFooter";
import { useSteadyScroll } from "../hooks/use-steady-scroll";
import { OPENING_SCRIPT } from "../lib/opening";
import { buildSeoTags, homeDescription } from "../site-config";

export const Route = createFileRoute("/")({
	head: () => ({
		...buildSeoTags({
			title: "Chelsea Commons",
			description: homeDescription,
			path: "/",
		}),
		styles: [{ children: "#loading-screen{display:none}" }],
	}),
	component: App,
});

const INTRO = [
	{
		text: "A community of young, ambitious builders, operators, and founders in New York and San Francisco, born out of a house in Chelsea.",
	},
	{
		text: "We host dinners, mixers, and events.",
		className: "text-neutral-500",
	},
];

function App() {
	useSteadyScroll();
	return (
		<div className="relative">
			<script
				// biome-ignore lint/security/noDangerouslySetInnerHtml: static script, no dynamic input
				dangerouslySetInnerHTML={{ __html: OPENING_SCRIPT }}
			/>
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section className="relative flex flex-col h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
					<div className="grid flex-1 place-items-center pt-16 md:pt-20">
						<h1 className="font-medium text-center text-[min(17.5vw,8.6svh)] min-[700px]:text-[min(8.2vw,12.4svh)] tracking-[-.045em] leading-[.94]">
							<span className="opening-lead">Ambition</span>
							<br />
							<span className="opening-left">loves</span>{" "}
							<br className="min-[700px]:hidden" />
							<span className="opening-right">company</span>
						</h1>
					</div>
					<p className="flex justify-between px-4 pb-2.5 text-[13px] leading-snug md:px-10 md:pb-3.5 md:text-sm">
						<span>New York, NY</span> <span>San Francisco, CA</span>
					</p>
					<PhotoBench className="relative h-[41%] shrink-0 md:h-[min(48%,38vw,600px)]" />
				</section>
				<section id="community" className="px-4 md:px-10 py-24 md:py-40">
					<SqueezeText
						className="relative max-w-[27em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty"
						parts={INTRO}
					/>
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
				<PartnerBench />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
