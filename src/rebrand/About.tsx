import { Manifesto } from "./Manifesto";
import { Navbar } from "./Navbar";
import { PageTitle } from "./PageTitle";
import { Painting } from "./Painting";
import { PhotoStrip } from "./PhotoStrip";
import { TwoCoastsFooter } from "./TwoCoastsFooter";

// Leaves out #42's section on the first cohort's schools, companies and numbers
// until the owner has confirmed them.
export function About() {
	return (
		<div className="relative">
			<Navbar />
			<main>
				{/* --room is the first screen's height without the bar or the city, so the
				    words are sized to leave the city on screen. They end in its sky,
				    beside the walk-ups, which is why it's mirrored. */}
				<section className="relative z-1 px-4 md:px-10 pt-3 md:pt-1 [--screen:var(--stable-vh,100svh)] [--room:calc(var(--screen)-68vw-82px)] min-[700px]:[--room:calc(var(--screen)-27vw-108px)]">
					<PageTitle>Who we are</PageTitle>
					<p className="mt-[clamp(1.25rem,var(--room)*.14,5rem)] max-w-[23em] text-[clamp(1.625rem,min(8.2vw,var(--room)*.095),2.25rem)] min-[700px]:text-[clamp(1.75rem,min(4.5vw,var(--room)*.135),5rem)] leading-[1.1] tracking-[-.03em] text-pretty">
						Ambitious students living together each summer.{" "}
						<span className="text-neutral-500">
							We started with an apartment in Chelsea, and we're growing in New
							York and <span className="whitespace-nowrap">San Francisco.</span>
						</span>
					</p>
				</section>
				<Painting
					name="street"
					className="-scale-x-100 -mt-[2vw] min-[700px]:-mt-[6vw]"
				/>

				{/* One gap throughout, the same as the footer's. It leaves out the white
				    under the paint and the strip's own margins. */}
				<div className="[--gap:96px] min-[700px]:[--gap:128px] pt-[calc(var(--gap)-8.5vw)] min-[700px]:pt-[calc(var(--gap)-4.6vw)]">
					<Manifesto />
					{/* Safari fills a highlight's gaps with the next box's color, which
					    here would cover the last line above. */}
					<div className="relative z-1 pt-(--gap) -my-6 [&::selection]:bg-transparent">
						<PhotoStrip />
					</div>
				</div>
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
