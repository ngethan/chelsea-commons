import { Link } from "@tanstack/react-router";

// Titles, sources and licenses are in public/art/CREDITS.md.

/** Bruegel's waiters carry dinner across the page as it scrolls. */
export function Waiters() {
	return (
		<div className="guests-walk relative z-10 overflow-x-clip pointer-events-none">
			<div className="w-[82vw] md:w-[min(46vw,78svh)]">
				<img
					loading="lazy"
					width={1400}
					height={1261}
					src="/art/waiters.webp"
					alt="Waiters carrying bowls of porridge on an old door, from The Peasant Wedding by Pieter Bruegel the Elder"
					className="block w-full h-auto -mb-2 md:-mb-3.5"
				/>
			</div>
		</div>
	);
}

/** Raphael's brooding philosopher sits on the line above the questions. */
export function Thinker() {
	return (
		<div className="relative z-10 flex justify-end px-8 md:px-[9vw] pt-20 md:pt-32 pointer-events-none">
			{/* The block rests on the line, so the boot below it hangs over. */}
			<div className="w-[190px] md:w-[clamp(230px,20vw,290px)]">
				<img
					loading="lazy"
					width={531}
					height={547}
					src="/art/thinker.webp"
					alt="A philosopher leaning on a block of marble, lost in thought, from The School of Athens by Raphael"
					className="block w-full h-auto mb-[-14.5%]"
				/>
			</div>
		</div>
	);
}

/** Veronese's wedding party fills the end of the page, in front of the name. */
export function PartyFooter() {
	return (
		<footer className="relative overflow-clip border-t border-border">
			<div className="px-6 md:px-12 py-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-3 text-sm text-muted-foreground">
				<div>
					<a
						href="mailto:hey@chelseacommons.co"
						className="hover:text-foreground"
					>
						hey@chelseacommons.co
					</a>
					<p>New York and San Francisco</p>
				</div>
				<div className="flex items-center gap-4 md:gap-6">
					<Link to="/privacy" className="hover:text-foreground no-underline">
						Privacy
					</Link>
					<Link to="/terms" className="hover:text-foreground no-underline">
						Terms
					</Link>
					<a
						href="https://www.linkedin.com/company/the-chelsea-commons/"
						target="_blank"
						rel="noopener noreferrer"
						className="hover:text-foreground"
					>
						LinkedIn
					</a>
				</div>
			</div>
			<div className="guests-party pt-24 md:pt-28">
				<p className="text-center text-[22.5vw] md:text-[12.6vw] leading-[.86] md:leading-[.9] tracking-[-.055em] md:tracking-[-.05em] md:whitespace-nowrap select-none">
					Chelsea <br className="md:hidden" />
					Commons
				</p>
				<picture>
					<source
						media="(max-width: 767px)"
						srcSet="/art/party-phone.webp"
						width={1200}
						height={838}
					/>
					<img
						loading="lazy"
						width={2600}
						height={741}
						src="/art/party.webp"
						alt="Guests, musicians and dogs crowded around a banquet, from The Wedding at Cana by Paolo Veronese"
						className="relative block w-full h-auto -mt-[6vw] md:-mt-[3.4vw] pointer-events-none"
					/>
				</picture>
			</div>
		</footer>
	);
}
