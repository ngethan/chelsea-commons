import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef } from "react";
import { PARTNERS } from "../LogoMarquee";
import { direct } from "./director";
import "./film.css";
import { PHOTOS, type Photo, photoUrl } from "./photos";
import { RING } from "./score";

const EMAIL = "hey@chelseacommons.co";

const useBrowserLayoutEffect =
	typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Chooses the film or the still version before the first paint. Without
 * scripts, WebGL2 or an appetite for motion, the page stays still. */
const CHOOSE = `(function(s){
	var r=s.parentElement;
	if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
	if(!document.createElement("canvas").getContext("webgl2"))return;
	r.setAttribute("data-film","");r.setAttribute("data-waiting","");
	try{if(localStorage.getItem("chelsea-film-seen"))r.setAttribute("data-seen","")}catch(e){}
})(document.currentScript)`;

const vars = (values: Record<string, string | number>) =>
	values as React.CSSProperties;

/** Words that arrive one after another when their scene does. */
function Words({ children, from = 0 }: { children: string; from?: number }) {
	return children.split(" ").map((word, i) => (
		<span key={i} className="word" style={vars({ "--i": i + from })}>
			{word}{" "}
		</span>
	));
}

function Letters({ text, end }: { text: string; end?: boolean }) {
	return [...text].map((letter, i) => (
		<span
			key={i}
			className="letter"
			{...(end ? { "data-end-letter": "" } : { "data-letter": "" })}
		>
			{letter}
		</span>
	));
}

/** Pictures for the still version. The film draws its own. */
function Stills({ photos, className }: { photos: Photo[]; className: string }) {
	return (
		<div className={`still ${className}`}>
			{photos.map((photo, i) => (
				<img
					key={photo.id}
					src={photoUrl(photo)}
					alt={photo.alt}
					loading="lazy"
					style={vars({
						"--i": i,
						"--size": RING[i][0],
						aspectRatio: photo.ratio,
						objectPosition: `${photo.focus[0] * 100}% ${photo.focus[1] * 100}%`,
					})}
				/>
			))}
		</div>
	);
}

function Rsvp({ children = "RSVP" }: { children?: string }) {
	return (
		<Link
			to="/rsvp"
			target="_blank"
			rel="noopener noreferrer"
			className="link-static pill"
		>
			{children}
		</Link>
	);
}

function Nav() {
	return (
		<header className="nav">
			<Link to="/" className="chip">
				Chelsea Commons
			</Link>
			<nav>
				<Link to="/about" className="chip">
					About
				</Link>
				<Link to="/events" className="chip">
					Events
				</Link>
				<Rsvp />
			</nav>
		</header>
	);
}

export function Film() {
	const root = useRef<HTMLDivElement>(null);
	const stage = useRef<HTMLDivElement>(null);

	useBrowserLayoutEffect(() => {
		const el = root.current;
		if (!el || !stage.current) return;
		const still = window.matchMedia("(prefers-reduced-motion: reduce)");
		let stop: (() => void) | null = null;
		const choose = () => {
			stop?.();
			stop = null;
			el.toggleAttribute("data-film", !still.matches);
			if (!still.matches && stage.current) stop = direct(el, stage.current);
			if (!stop) {
				el.removeAttribute("data-film");
				el.removeAttribute("data-waiting");
			}
		};
		choose();
		still.addEventListener("change", choose);
		return () => {
			still.removeEventListener("change", choose);
			stop?.();
		};
	}, []);

	return (
		<div ref={root} className="film" suppressHydrationWarning>
			<script
				// biome-ignore lint/security/noDangerouslySetInnerHtml: static, no input
				dangerouslySetInnerHTML={{ __html: CHOOSE }}
			/>
			<div ref={stage} className="stage" aria-hidden="true" />
			<Nav />
			<button type="button" data-pause className="pause">
				Pause motion
			</button>

			<main>
				<section data-scene="hero" data-on="" className="scene hero">
					<h1 data-title data-on="" className="huge title">
						<span className="sr-only">Ambition loves company</span>
						<span aria-hidden="true">
							<span data-ambition className="line">
								Ambition
							</span>
							<span className="line company">
								<span className="part">
									<Letters text="loves" />
								</span>{" "}
								<span className="part">
									<Letters text="company" />
								</span>
							</span>
						</span>
					</h1>
					<Stills photos={PHOTOS.slice(0, 12)} className="strip" />
				</section>

				<section data-scene="ring" className="scene light">
					<Stills photos={PHOTOS.slice(0, 12)} className="ring" />
					<div className="center">
						<p className="intro">
							<Words>
								A community of young, ambitious builders, operators, and
								founders in New York and San Francisco, born out of a house in
								Chelsea. We host dinners, mixers, and events across both cities.
							</Words>
						</p>
						<p>
							<Words from={12}>Want to come to an event? Fill out our</Words>
							<span className="word" style={vars({ "--i": 21 })}>
								<Link
									to="/rsvp"
									target="_blank"
									rel="noopener noreferrer"
									className="link-static line-link"
								>
									interest form
								</Link>
								!
							</span>
						</p>
					</div>
				</section>

				<section data-scene="wheel" className="scene wheel">
					<Stills photos={PHOTOS.slice(12)} className="fan" />
					<div className="center">
						<h2>
							<Words>Past events</Words>
						</h2>
						<p>
							<Words from={2}>
								Dinners, mixers, and gatherings across New York and San
								Francisco.
							</Words>
						</p>
						<p>
							<span className="word" style={vars({ "--i": 11 })}>
								<Link to="/events" className="link-static line-link">
									See all
								</Link>
							</span>
						</p>
					</div>
				</section>

				<div data-frame className="frame">
					<p>You (hopefully)</p>
					<p>Come to the next one and we'll get you in a photo!</p>
					<Rsvp />
				</div>

				<section data-scene="partners" className="scene partners light">
					<div className="center">
						<h2>
							<Words>In partnership with</Words>
						</h2>
						<ul className="logos">
							{PARTNERS.map((partner, i) => (
								<li key={partner.name} style={vars({ "--i": i })}>
									<a
										href={partner.url}
										target="_blank"
										rel="noopener noreferrer"
										className="link-static"
									>
										<img src={partner.logo} alt={partner.name} loading="lazy" />
									</a>
								</li>
							))}
						</ul>
						<p>
							<Words from={8}>Want to host or sponsor an event with us?</Words>
							<span className="word" style={vars({ "--i": 17 })}>
								<a href={`mailto:${EMAIL}`} className="line-link">
									{EMAIL}
								</a>
							</span>
						</p>
					</div>
				</section>

				<div data-track className="track" />
			</main>

			<footer data-scene="end" className="scene end">
				<p className="name">
					<span className="sr-only">Chelsea Commons</span>
					<span aria-hidden="true">
						<span className="part">
							<Letters text="Chelsea" end />
						</span>{" "}
						<span className="part">
							<Letters text="Commons" end />
						</span>
					</span>
				</p>
				<div className="credits">
					<p>
						Chelsea Commons is coming to six cities this fall.{" "}
						<Link to="/fall2026" className="link-static line-link">
							More info
						</Link>
					</p>
					<p>Chelsea, New York, NY and San Francisco, CA</p>
					<ul>
						<li>
							<a href={`mailto:${EMAIL}`} className="line-link">
								{EMAIL}
							</a>
						</li>
						<li>
							<Link to="/privacy" className="line-link">
								Privacy
							</Link>
						</li>
						<li>
							<Link to="/terms" className="line-link">
								Terms
							</Link>
						</li>
						<li>
							<a
								href="https://www.linkedin.com/company/the-chelsea-commons/"
								target="_blank"
								rel="noopener noreferrer"
								className="line-link"
							>
								LinkedIn
							</a>
						</li>
					</ul>
				</div>
			</footer>
		</div>
	);
}
