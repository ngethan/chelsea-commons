/**
 * Draws the photos. WebGL2 because a photo smears when it moves fast, and there
 * are twenty of them moving at once on a phone. In CSS a blur repaints each one
 * every frame; here it is one quad.
 */
import { PHOTOS, type Rgb, photoUrl } from "./photos";
import type { Tile } from "./score";

const VERTEX = `#version 300 es
in vec2 corner;
uniform vec2 uScreen, uCenter, uSize, uSmear;
uniform float uRot;
out vec2 vAt;
void main() {
	vAt = corner * (uSize * .5 + abs(uSmear) * .5 + 1.5);
	float c = cos(uRot), s = sin(uRot);
	vec2 p = uCenter + vec2(vAt.x * c - vAt.y * s, vAt.x * s + vAt.y * c);
	gl_Position = vec4(p.x / uScreen.x * 2. - 1., 1. - p.y / uScreen.y * 2., 0., 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
uniform vec2 uSize, uSmear, uCrop, uCropAt;
uniform float uRadius, uPicture;
uniform vec3 uColor;
uniform int uSteps;
uniform sampler2D uPhoto;
out vec4 frag;
void main() {
	vec3 color = vec3(0.);
	float cover = 0.;
	// Grain between the samples, so a long smear blurs instead of combing.
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
	for (int i = 0; i < 12; i++) {
		if (i >= uSteps) break;
		float t = uSteps == 1 ? 0. : (float(i) + grain) / float(uSteps - 1) - .5;
		vec2 p = vAt + uSmear * t;
		vec2 q = abs(p) - uSize * .5 + uRadius;
		float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRadius;
		float inside = clamp(.5 - edge, 0., 1.);
		vec3 photo = texture(uPhoto, uCropAt + (p / uSize + .5) * uCrop).rgb;
		color += inside * mix(uColor, photo, uPicture);
		cover += inside;
	}
	float n = float(uSteps);
	frag = vec4(color, cover) / n;
}`;

const UNIFORMS = [
	"uScreen",
	"uCenter",
	"uSize",
	"uSmear",
	"uRot",
	"uCrop",
	"uCropAt",
	"uRadius",
	"uPicture",
	"uColor",
	"uSteps",
] as const;

export type Renderer = ReturnType<typeof createRenderer>;

export function createRenderer(canvas: HTMLCanvasElement) {
	const gl = canvas.getContext("webgl2", {
		alpha: false,
		antialias: false,
		powerPreference: "high-performance",
	});
	if (!gl) return null;

	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, FRAGMENT],
	] as const) {
		const shader = gl.createShader(type) as WebGLShader;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.bindAttribLocation(program, 0, "corner");
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
	gl.useProgram(program);

	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
		gl.STATIC_DRAW,
	);
	gl.enableVertexAttribArray(0);
	gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

	const u = Object.fromEntries(
		UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
	) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation>;

	const loaded = new Map<number, WebGLTexture>();
	let scale = 1;
	let destroyed = false;

	async function load(photo: number) {
		try {
			const response = await fetch(photoUrl(PHOTOS[photo]));
			if (!response.ok) return;
			const bitmap = await createImageBitmap(await response.blob());
			if (destroyed || !gl) return;
			const texture = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				bitmap,
			);
			gl.generateMipmap(gl.TEXTURE_2D);
			gl.texParameteri(
				gl.TEXTURE_2D,
				gl.TEXTURE_MIN_FILTER,
				gl.LINEAR_MIPMAP_LINEAR,
			);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			bitmap.close();
			loaded.set(photo, texture);
		} catch {
			// The tile keeps its sampled color, which is a finished look of its own.
		}
	}

	function quad(t: Tile, smearX: number, smearY: number, round = 0) {
		if (!gl) return;
		const texture = t.photo === null ? undefined : loaded.get(t.photo);
		const w = Math.max(t.w * scale, 0.01);
		const h = Math.max(t.h * scale, 0.01);
		const smear = Math.hypot(smearX, smearY) * scale;
		const cos = Math.cos(t.rot);
		const sin = Math.sin(t.rot);
		gl.uniform2f(u.uCenter, t.x * scale, t.y * scale);
		gl.uniform2f(u.uSize, w, h);
		gl.uniform2f(
			u.uSmear,
			smear < 3 ? 0 : (smearX * cos + smearY * sin) * scale,
			smear < 3 ? 0 : (smearY * cos - smearX * sin) * scale,
		);
		gl.uniform1i(
			u.uSteps,
			smear < 3 ? 1 : Math.min(12, 4 + Math.round(smear / 10)),
		);
		gl.uniform1f(u.uRot, t.rot);
		gl.uniform1f(u.uRadius, (round * Math.min(w, h)) / 2);
		gl.uniform1f(u.uPicture, texture ? 1 : 0);
		gl.uniform3f(u.uColor, ...t.color);
		if (texture && t.photo !== null) {
			const { ratio, focus } = PHOTOS[t.photo];
			const shape = w / h;
			const cropX = shape > ratio ? 1 : shape / ratio;
			const cropY = shape > ratio ? ratio / shape : 1;
			const place = (f: number, crop: number) =>
				Math.min(1 - crop, Math.max(0, f - crop / 2));
			gl.uniform2f(u.uCrop, cropX, cropY);
			gl.uniform2f(u.uCropAt, place(focus[0], cropX), place(focus[1], cropY));
			gl.bindTexture(gl.TEXTURE_2D, texture);
		}
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
	}

	return {
		load,
		ready: (photo: number) => loaded.has(photo),
		resize(width: number, height: number, density: number) {
			scale = density;
			canvas.width = Math.round(width * density);
			canvas.height = Math.round(height * density);
			gl.viewport(0, 0, canvas.width, canvas.height);
			gl.uniform2f(u.uScreen, canvas.width, canvas.height);
		},
		clear([r, g, b]: Rgb) {
			gl.clearColor(r, g, b, 1);
			gl.clear(gl.COLOR_BUFFER_BIT);
		},
		tile(t: Tile, smearX: number, smearY: number) {
			if (t.alpha > 0 && t.w > 0.1 && t.h > 0.1) quad(t, smearX, smearY);
		},
		disc(x: number, y: number, r: number, color: Rgb) {
			const size = { x, y, w: r * 2, h: r * 2, rot: 0, z: 0, alpha: 1 };
			quad({ ...size, photo: null, color }, 0, 0, 1);
		},
		destroy() {
			destroyed = true;
			gl.getExtension("WEBGL_lose_context")?.loseContext();
		},
	};
}
