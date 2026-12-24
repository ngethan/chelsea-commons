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
					<figure key={alt}>
						<img
							src={`/roll/${number}.webp`}
							alt={alt}
							loading={
								intro || [3, 4, 5, 7, 9, 11].includes(number) ? "lazy" : "eager"
							}
						/>
						<span aria-hidden="true" className="frame-number font-mono">
							{String(number).padStart(2, "0")}
						</span>
						{number === 2 && (
							<svg
								className="circle"
								aria-hidden="true"
								viewBox="0 0 300 220"
								preserveAspectRatio="none"
								fill="none"
								stroke="currentColor"
								strokeLinecap="round"
							>
								<path
									pathLength="1"
									strokeWidth="5"
									d="M226 14C156 -2 9 32 10 132C7 191 71 217 162 205C249 193 304 126 288 66C275 20 213 3 144 18C102 27 61 50 35 68"
								/>
								<path
									pathLength="1"
									strokeWidth="1.8"
									d="M205 8C121 3 2 41 5 136C2 203 90 224 175 205C247 188 306 119 290 68C274 18 214 -2 131 17C92 26 62 46 35 62"
								/>
							</svg>
						)}
						{number === 10 && (
							<svg
								className="tick"
								aria-hidden="true"
								viewBox="0 0 76 70"
								fill="none"
								stroke="currentColor"
								strokeLinecap="round"
								strokeLinejoin="round"
							>
								<path
									pathLength="1"
									strokeWidth="6"
									d="M5 37Q13 40 23 63Q47 21 71 4"
								/>
								<path
									pathLength="1"
									strokeWidth="1.7"
									d="M4 33Q12 36 21 62Q44 23 68 3"
								/>
							</svg>
						)}
					</figure>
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
						setTimeout(finish, 2600);
					})();
				`,
				}}
			/>

			{!home && (
				<div aria-hidden="true" className="site-intro on-film">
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
