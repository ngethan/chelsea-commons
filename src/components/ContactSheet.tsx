const frames = [
	"Hands around the candlelit table",
	"Laughing together on the rooftop",
	"Bottles at the rooftop bar",
	"Dinner by candlelight",
	"Mid-story at dinner",
	"Poker night",
	"Under the lights at dinner",
	"In the kitchen together",
	"Passing the pasta",
	"Laughing across the table",
	"Pouring coffee",
	"Friends together on the boat",
];

function Strip({ start, intro }: { start: number; intro: boolean }) {
	return (
		<div className="strip">
			{frames.slice(start, start + 6).map((alt, i) => {
				const number = start + i + 1;
				return (
					<img
						key={alt}
						src={`/roll/${number}.webp`}
						alt={alt}
						loading={
							intro || [4, 5, 7, 8, 11].includes(number) ? "lazy" : "eager"
						}
					/>
				);
			})}
		</div>
	);
}

export function SiteOpening({ home }: { home: boolean }) {
	return (
		<>
			{/* Start before hydration so a returning visitor never sees the opening. */}
			<script
				// biome-ignore lint/security/noDangerouslySetInnerHtml: static opening, no user input
				dangerouslySetInnerHTML={{
					__html: `
					(() => {
						if (matchMedia('(prefers-reduced-motion: reduce)').matches || scrollY) return;
						try {
							if (sessionStorage.getItem('roll-opened')) return;
							sessionStorage.setItem('roll-opened', '1');
						} catch { return; }
						const root = document.documentElement;
						root.setAttribute('data-advance', '');
						const skip = new AbortController();
						function finish() {
							root.removeAttribute('data-advance');
							skip.abort();
						}
						for (const type of ['wheel','scroll','pointerdown','keydown','pagehide']) {
							window.addEventListener(type, finish, { passive: true, signal: skip.signal });
						}
						setTimeout(finish, 1850);
					})();
				`,
				}}
			/>

			{!home && (
				<div aria-hidden="true" className="site-intro">
					<Proof intro />
				</div>
			)}
		</>
	);
}

function Proof({ intro = false }: { intro?: boolean }) {
	return (
		<div className="proof">
			<Strip start={0} intro={intro} />
			<div className="roll-title" aria-hidden="true">
				Chelsea Commons
				<span className="counter font-mono">
					<span>01 02 03 04 05 06 07 08 09 10 11 12</span>
				</span>
			</div>
			{!intro && (
				<h1 className="relative font-medium text-center tracking-[-.043em] leading-[.91]">
					Ambition
					<br />
					loves <br className="min-[700px]:hidden" />
					company
				</h1>
			)}
			<Strip start={6} intro={intro} />
		</div>
	);
}

export function ContactSheet() {
	return (
		<section className="contact-sheet">
			<Proof />
			<div className="flex justify-between items-center text-sm md:text-base">
				<span>New York, NY</span>
				<span>San Francisco, CA</span>
			</div>
		</section>
	);
}
