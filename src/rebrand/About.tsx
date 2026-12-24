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
				<Painting name="street" />
				<div className="px-4 md:px-10 pt-12 md:pt-16 pb-14 md:pb-24">
					<PageTitle>Who we are</PageTitle>
					<p className="mt-12 md:mt-24 max-w-[27em] text-[clamp(1.75rem,3.6vw,4.25rem)] leading-[1.1] tracking-[-.03em] text-pretty">
						Founders, researchers, and engineers living together in Chelsea.{" "}
						<span className="text-neutral-500">
							A new cohort every season, at the center of a growing community
							across New York.
						</span>
					</p>
				</div>

				<PhotoStrip />

				<section className="px-4 md:px-10 py-14 md:py-20">
					<p className="text-lg">
						Reach us at{" "}
						<a
							href="mailto:hey@chelseacommons.co"
							className="link-static underline underline-offset-4"
						>
							hey@chelseacommons.co
						</a>
						.
					</p>
				</section>
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
