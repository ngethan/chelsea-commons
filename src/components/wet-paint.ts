// Slides a painting along its own brushstrokes. `flow` holds each stroke's
// direction in red and green. Two copies slide and trade places before either
// has moved far, so the paint keeps running and never smears.
const VERTEX = `
attribute vec2 corner;
varying vec2 uv;
void main() {
	uv = vec2(corner.x, 1.0 - corner.y);
	gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 uv;
uniform sampler2D paint;
uniform sampler2D flow;
uniform float time;
const float REACH = 0.05;
void main() {
	vec2 along = (texture2D(flow, uv).rg - 0.502) * vec2(REACH, REACH * 1.385);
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
	const gl = canvas.getContext("webgl", { antialias: false, depth: false });
	const program = gl?.createProgram();
	if (!gl || !program) return null;
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return null;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
	gl.useProgram(program);

	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([0, 0, 2, 0, 0, 2]),
		gl.STATIC_DRAW,
	);
	const corner = gl.getAttribLocation(program, "corner");
	gl.enableVertexAttribArray(corner);
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	for (const [unit, name, image] of [
		[0, "paint", paint],
		[1, "flow", flow],
	] as const) {
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
		for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
			gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.uniform1i(gl.getUniformLocation(program, name), unit);
	}
	const time = gl.getUniformLocation(program, "time");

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
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	};
}
