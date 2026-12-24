import { glPaint } from "./gl-paint";

// Slides a painting along its own brushstrokes. `flow` holds each stroke's
// direction in red and green. Two copies slide and trade places before either
// has moved far, so the paint keeps running and never smears.
const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D paint;
uniform sampler2D flow;
uniform float time;
const float REACH = 0.035;
void main() {
	vec2 along = (texture2D(flow, uv).rg - 0.502) * vec2(REACH, REACH * 1.79);
	// Neighbouring strokes trade places at different moments, so nothing pulses.
	float stagger = 0.23 * sin(uv.x * 9.0 + uv.y * 5.0) + 0.17 * sin(uv.y * 17.0 - uv.x * 4.0);
	float a = fract(time + stagger);
	float b = fract(a + 0.5);
	gl_FragColor = mix(
		texture2D(paint, uv - along * (a - 0.5)),
		texture2D(paint, uv - along * (b - 0.5)),
		smoothstep(0.2, 0.8, abs(a * 2.0 - 1.0))
	);
}`;

/** Returns a function that draws the paint at a given time, or null without WebGL. */
export function wetPaint(
	canvas: HTMLCanvasElement,
	paint: HTMLImageElement,
	flow: HTMLImageElement,
) {
	const quad = glPaint(canvas, FRAGMENT);
	if (!quad) return null;
	const { gl, at } = quad;
	gl.uniform1i(at("paint"), quad.load(paint));
	gl.uniform1i(at("flow"), quad.load(flow));
	const time = at("time");

	return (seconds: number) => {
		const width = Math.min(
			paint.naturalWidth,
			Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.5)),
		);
		const height = Math.round(
			(width * paint.naturalHeight) / paint.naturalWidth,
		);
		if (canvas.width !== width) {
			canvas.width = width;
			canvas.height = height;
			gl.viewport(0, 0, width, height);
		}
		// Only shade the columns on screen: a phone shows the middle half.
		const box = canvas.getBoundingClientRect();
		const scale = width / box.width;
		const left = Math.max(0, Math.floor(-box.left * scale));
		gl.enable(gl.SCISSOR_TEST);
		gl.scissor(
			left,
			0,
			Math.min(width, Math.ceil((innerWidth - box.left) * scale)) - left,
			height,
		);
		gl.uniform1f(time, seconds % 1);
		quad.draw();
	};
}
