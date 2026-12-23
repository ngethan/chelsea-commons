import { Link } from "@tanstack/react-router";
import "./footer.css";

export function Footer() {
	return (
		<footer className="overflow-hidden bg-background text-foreground">
			<div className="flex flex-wrap items-end justify-between gap-5 px-4 py-8 text-base md:px-10 md:py-12 [&_a:hover]:underline underline-offset-4">
				<div>
					<a href="mailto:hey@chelseacommons.co">hey@chelseacommons.co</a>
					<p>New York and San Francisco</p>
				</div>
				<div className="flex gap-6">
					<Link to="/privacy">Privacy</Link>
					<Link to="/terms">Terms</Link>
					<a
						href="https://www.linkedin.com/company/the-chelsea-commons/"
						target="_blank"
						rel="noopener noreferrer"
					>
						LinkedIn
					</a>
				</div>
			</div>
			<div className="relative grid text-center text-[21vw] leading-[.89] tracking-[-.055em] sm:text-[12.3vw]">
				<div className="dinner-table" aria-hidden="true">
					<img src="/after-dinner.webp" alt="" loading="lazy" />
				</div>
				<div className="relative col-start-1 row-start-1">Chelsea Commons</div>
			</div>
		</footer>
	);
}
