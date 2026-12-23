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

/** The page melts into Veronese's sky, and the party's floor into the green of a guest's robe. */
export function FeastFooter() {
	return (
		<footer className="relative overflow-clip bg-[#0d2a1a] text-white pb-[env(safe-area-inset-bottom)]">
			<div className="guests-feast bg-[linear-gradient(white_70%,transparent_70%)]">
				<picture>
					<source
						media="(max-width: 767px)"
						srcSet="/art/feast-phone.webp"
						width={1170}
						height={1691}
					/>
					<img
						loading="lazy"
						width={2400}
						height={2016}
						src="/art/feast-small.webp"
						srcSet="/art/feast-small.webp 1500w, /art/feast.webp 2400w"
						sizes="100vw"
						alt="Guests, musicians and dogs at a banquet under an open sky, from The Wedding at Cana by Paolo Veronese"
						className="block w-full h-auto pointer-events-none"
					/>
				</picture>
			</div>
			{/* Joined and nested capitals, the way Renaissance stonecutters fitted a name to a stone. */}
			<p className="guests-name relative px-6 md:px-12 pt-9 md:pt-10 flex flex-col md:flex-row items-center md:justify-between gap-y-4 select-none">
				<img
					src="/art/name-chelsea.svg"
					width={3537}
					height={764}
					alt="Chelsea"
					className="block h-auto w-[71.9%] md:w-[39.8%]"
				/>
				<img
					src="/art/name-commons.svg"
					width={4899}
					height={764}
					alt="Commons"
					className="block h-auto w-full md:w-[55.2%]"
				/>
			</p>
			<div className="relative px-6 md:px-12 pt-10 md:pt-12 pb-6 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 text-sm">
				<div>
					<a
						href="mailto:hey@chelseacommons.co"
						className="hover:underline underline-offset-4"
					>
						hey@chelseacommons.co
					</a>
					<p>New York and San Francisco</p>
				</div>
				<div className="flex items-center gap-4 md:gap-6">
					<Link to="/privacy" className="hover:underline underline-offset-4">
						Privacy
					</Link>
					<Link to="/terms" className="hover:underline underline-offset-4">
						Terms
					</Link>
					<a
						href="https://www.linkedin.com/company/the-chelsea-commons/"
						target="_blank"
						rel="noopener noreferrer"
						className="hover:underline underline-offset-4"
					>
						LinkedIn
					</a>
				</div>
			</div>
		</footer>
	);
}
