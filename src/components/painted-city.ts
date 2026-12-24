import { glPaint } from "./gl-paint";

/** Drawings a second. The paint goes on like hand-drawn film; the photos stay smooth. */
export const DRAWN = 12;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D city;
uniform sampler2D strokes;
uniform float painted;
uniform float lit;
void main() {
	vec4 paint = texture2D(city, uv);
	vec2 when = texture2D(strokes, uv).rg;
	float wet = smoothstep(-0.01, 0.01, painted * 1.02 - when.r);
	float sun = smoothstep(-0.03, 0.03, lit * 1.06 - 0.03 - when.g);
	// Before the light comes it is one blue, thick to thin.
	float tone = dot(paint.rgb, vec3(0.3, 0.59, 0.11)) / max(paint.a, 0.001);
	vec3 early = mix(vec3(0.02, 0.1, 0.42), vec3(0.2, 0.4, 0.85), smoothstep(0.08, 0.5, tone));
	early = mix(early, vec3(0.82, 0.9, 1.0), smoothstep(0.42, 0.92, tone));
	gl_FragColor = vec4(mix(early * paint.a, paint.rgb, sun), paint.a) * wet;
}`;

type View = "wide" | "tall";
/** Height over width. */
export const RATIO = { wide: 0.4242, tall: 1.2818 };

/** The part of the painting that suits the screen. The styles make the same choice. */
export function viewFor(width: number, height: number): View {
	return width < 700 || width < height ? "tall" : "wide";
}

async function picture(src: string) {
	const image = new Image();
	image.src = src;
	await image.decode();
	return image;
}

/** Shows the city part painted and part lit, each from 0 to 1. */
export type Paint = (painted: number, lit: number) => void;

/**
 * Loads the city onto a canvas. A second canvas, laid over the first, gets the
 * near rooftops alone, so things can stand between the two.
 */
export async function paintCity(
	canvas: HTMLCanvasElement,
	front?: HTMLCanvasElement | null,
): Promise<Paint | null> {
	const view = viewFor(innerWidth, innerHeight);
	const pixels = canvas.clientWidth * Math.min(devicePixelRatio, 1.5);
	const size = view === "tall" ? 900 : pixels > 1900 ? 2752 : 1600;
	const files = [`${view}-${size}`, `${view}-strokes`];
	if (front) files.push(`${view}-front`);
	const [city, strokes, near] = await Promise.all(
		files.map((file) => picture(`/home/${file}.webp`)),
	);
	const quad = glPaint(canvas, FRAGMENT);
	if (!quad) return null;
	const { gl, at } = quad;
	const width = Math.round(Math.min(pixels, city.width));
	const height = Math.round((width * city.height) / city.width);
	canvas.width = width;
	canvas.height = height;
	gl.viewport(0, 0, width, height);
	gl.uniform1i(at("city"), quad.load(city));
	gl.uniform1i(at("strokes"), quad.load(strokes));
	const amount = at("painted");
	const light = at("lit");
	const over = front?.getContext("2d");
	if (front) {
		front.width = width;
		front.height = height;
	}
	return (painted, lit) => {
		gl.uniform1f(amount, painted);
		gl.uniform1f(light, lit);
		quad.draw();
		if (!over) return;
		over.globalCompositeOperation = "copy";
		over.drawImage(canvas, 0, 0);
		over.globalCompositeOperation = "destination-in";
		over.drawImage(near, 0, 0, width, height);
	};
}

/** How long to wait for the paint before showing the page without it. */
const PATIENCE = 1800;

/**
 * Runs the opening's clock from when the paint is ready. Scrolling, tapping or a
 * key hurries it: the script in __root.tsx listens for those. `show` gets the seconds, or null if the paint never came, and
 * returns false once it is over.
 */
export function playOpening(
	loading: Promise<Paint | null>,
	show: (seconds: number, paint: Paint | null) => boolean,
) {
	let frame = 0;
	let last = 0;
	let seconds = 0;
	function stop() {
		cancelAnimationFrame(frame);
		clearTimeout(late);
		started = true;
	}
	let started = false;
	function start(paint: Paint | null) {
		if (started) return;
		started = true;
		clearTimeout(late);
		if (!paint) {
			show(0, null);
			return stop();
		}
		frame = requestAnimationFrame(function draw(now) {
			frame = requestAnimationFrame(draw);
			const hurry = "hurry" in document.documentElement.dataset ? 5 : 1;
			seconds += (last ? Math.min((now - last) / 1000, 0.05) : 0) * hurry;
			last = now;
			if (!show(seconds, paint)) stop();
		});
	}
	const late = setTimeout(() => start(null), PATIENCE);
	loading.catch(() => null).then(start);
	return stop;
}
