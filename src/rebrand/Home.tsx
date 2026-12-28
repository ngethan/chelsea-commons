import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { Navbar } from "./Navbar";
import { Painting } from "./Painting";
import { PastEvents } from "./PastEvents";
import { PhotoDepth } from "./PhotoDepth";
import { PhotoOrbit } from "./PhotoOrbit";
import { TwoCoastsFooter } from "./TwoCoastsFooter";
import { Opening } from "./opening/Opening";

export function Home() {
	return (
		<div className="relative">
			<Navbar className="absolute top-0 inset-x-0 z-10" />
			<main>
				<section
					data-hero
					className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip"
				>
					<PhotoOrbit />
					<PhotoDepth />
					<h1 className="relative pointer-events-none select-none font-medium text-center text-[min(17vw,8.5svh)] phone:text-[min(10.4vw,6.4svh)] phone:top-[2.5%] min-[700px]:text-[min(7.75vw,11.8svh)] tracking-[-.045em] leading-[.94]">
						Ambition
						<br />
						loves<span className="hidden min-[700px]:inline"> </span>
						<br className="min-[700px]:hidden" />
						company
					</h1>
					<span className="orbit-cue absolute bottom-4 left-4 md:bottom-8 md:left-10 text-[13px] md:text-sm leading-snug pointer-events-none">
						New York, NY
						<br />
						San Francisco, CA
					</span>
				</section>
				{/* The words sit in the painting's sky, beside its tallest tower. */}
				<section
					id="community"
					className="relative z-1 px-4 md:px-10 pt-20 pb-10 md:pt-24 md:pb-14 lg:pb-0"
				>
					<p className="max-w-[27em] lg:max-w-[18em] text-[clamp(2rem,4vw,5rem)] leading-[1.07] tracking-[-.03em] text-pretty">
						A summer community for exceptional interns,{" "}
						<span className="text-neutral-500">
							built around our hacker houses and startup events{" "}
							<span className="whitespace-nowrap">in New York</span>{" "}
							<span className="whitespace-nowrap">and San Francisco.</span>
						</span>
					</p>
					<p className="mt-10 text-lg text-pretty">
						Want to come to an event? Fill out our{" "}
						<a
							href="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="underline underline-offset-4"
						>
							interest form
						</a>
						!
					</p>
				</section>
				{/* The bottom margins take up the bare paper under its brushed edge. */}
				<Painting
					name="rise"
					className="-mb-[7.5vw] min-[700px]:-mb-[3.5vw] lg:-mt-[min(13.5vw,19vw-72px)]"
				/>
				<div className="pt-10 pb-8 md:pt-17 md:pb-14">
					<LogoMarquee label="In partnership with" logos={PARTNERS} overlay />
				</div>
				<PastEvents />
			</main>
			<TwoCoastsFooter />
			<Opening />
		</div>
	);
}
