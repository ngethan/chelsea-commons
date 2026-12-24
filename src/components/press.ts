// Draws the hero on one canvas: photos and solid blocks trimmed square, and the
// headline printed from three plates. Ink multiplies where it overlaps, as it
// does on paper, so the plates only make black once they are in register.

export const INKS = ["red", "blue", "black"] as const;
/** The --ink-* colors in styles.css, as shares of light. */
const LIGHT: readonly (readonly [number, number, number])[] = [
	[236 / 255, 62 / 255, 38 / 255],
	[6 / 255, 82 / 255, 222 / 255],
	[0, 0, 0],
];

type Placed = {
	/** Pixels from the middle of the canvas, then toward the viewer. */
	x: number;
	y: number;
	z: number;
	/** Turns around the x, y and z axes, in radians. */
	turn: readonly [number, number, number];
	width: number;
	height: number;
	opacity: number;
};
export type Print = Placed & {
	/** Index the photo or solid was loaded at. */
	sheet: number;
	/** Left, top, right and bottom of the part shown, as shares of the photo. */
	crop: readonly [number, number, number, number];
	/** Solids show the paper in places. Photos never do. */
	dry: boolean;
};
/** The headline in one ink. */
export type Impression = Placed & {
	/** Index in INKS. */
	ink: number;
	/** 1 is a plate seen up close, rough and dry in places. 0 is finished type. */
	close: number;
	/** Direction the ink is pulled, then how far it has got in pixels. */
	pull: readonly [number, number, number];
	/** Changes when the plate is inked again. */
	redraw: number;
};

const VERTEX = `#version 300 es
in vec2 corner;
uniform vec2 view;
uniform vec3 at;
uniform vec3 turn;
uniform vec2 size;
out vec2 uv;
out vec2 spot;
void main() {
	uv = corner;
	vec3 p = vec3((corner - 0.5) * size, 0.0);
	vec3 c = cos(turn), s = sin(turn);
	p.xy = vec2(p.x * c.z - p.y * s.z, p.x * s.z + p.y * c.z);
	p.yz = vec2(p.y * c.x, p.y * s.x);
	p.xz = vec2(p.x * c.y + p.z * s.y, p.z * c.y - p.x * s.y);
	p += at;
	spot = p.xy;
	gl_Position = vec4(p.xy / view * vec2(2.0, -2.0), 0.0, 1.0 - p.z / 1000.0);
}`;

const PHOTO = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D photo;
uniform sampler2D tooth;
uniform vec2 size;
uniform vec4 crop;
uniform vec2 grain;
uniform float opacity;
uniform float dry;
void main() {
	vec2 inside = uv * size;
	float rough = texture(tooth, (inside + grain) / 256.0).r;
	vec2 rim = min(inside, size - inside);
	float edge = min(rim.x, rim.y);
	float soft = fwidth(edge) + 0.35;
	float ink = smoothstep(-soft, soft, edge - rough) * opacity;
	vec2 paper = uv * size / 90.0 + grain;
	float patchy = texture(tooth, paper * 0.13 + 0.4).r;
	ink *= 1.0 - dry * smoothstep(0.5, 0.62, texture(tooth, paper).g * (0.35 + patchy * patchy));
	color = vec4(texture(photo, mix(crop.xy, crop.zw, uv)).rgb * ink, ink);
}`;

const BLOCK = `#version 300 es
precision highp float;
in vec2 uv;
in vec2 spot;
out vec4 color;
uniform sampler2D block;
uniform sampler2D tooth;
uniform vec3 light;
uniform vec2 weave;
uniform vec2 grain;
uniform vec3 pull;
uniform float close;
uniform float opacity;
void main() {
	vec2 paper = uv * weave + grain;
	vec2 rough = texture(tooth, paper).rg;
	float dry = texture(tooth, paper * 0.13 + 0.4).r;
	float texels = max(1.0, fwidth(uv.x) * float(textureSize(block, 0).x));
	float shape = textureLod(block, uv, max(2.6 * close, log2(texels))).r;
	float cut = 0.5 + (rough.r - 0.5) * 0.36 * close;
	float ink = smoothstep(-1.0, 1.0, (shape - cut) / max(fwidth(shape), 0.01));
	// The block runs dry in patches, and the squeegee stops along a rough line.
	ink *= 1.0 - close * smoothstep(0.5, 0.62, rough.g * (0.35 + dry * dry));
	float front = pull.z - dot(spot, pull.xy) + (dry - 0.5) * 190.0 * length(pull.xy);
	color = vec4(mix(vec3(1.0), light, ink * step(0.0, front) * opacity), 1.0);
}`;

function compile(gl: WebGL2RenderingContext, fragment: string) {
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return null;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.bindAttribLocation(program, 0, "corner");
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
	const at = (name: string) => gl.getUniformLocation(program, name);
	gl.useProgram(program);
	gl.uniform1i(at("photo"), 0);
	gl.uniform1i(at("block"), 0);
	gl.uniform1i(at("tooth"), 1);
	return { program, at };
}

function sheet(width: number, height: number) {
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(width);
	canvas.height = Math.round(height);
	const context = canvas.getContext("2d");
	if (context) context.fillStyle = "white";
	return { canvas, context };
}

/** Draws text exactly where the page has it, large enough to see up close. */
function cutType(text: HTMLElement) {
	const box = text.getBoundingClientRect();
	const scale = Math.min(6, 2048 / box.width);
	const { canvas, context } = sheet(box.width * scale, box.height * scale);
	if (!context) return null;
	const { fontWeight, fontSize, fontFamily } = getComputedStyle(text);
	context.scale(scale, scale);
	context.font = `${fontWeight} ${fontSize} ${fontFamily}`;
	const ascent = context.measureText("A").fontBoundingBoxAscent;
	const range = document.createRange();
	const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
	// Letter by letter, so spacing and line breaks match the page.
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const letters = node.textContent ?? "";
		for (let i = 0; i < letters.length; i++) {
			range.setStart(node, i);
			range.setEnd(node, i + 1);
			const spot = range.getBoundingClientRect();
			if (spot.width)
				context.fillText(
					letters[i],
					spot.left - box.left,
					spot.top - box.top + ascent,
				);
		}
	}
	return { canvas, box };
}

/** Sets up the press on a canvas, or returns null without WebGL. */
export function createPress(canvas: HTMLCanvasElement) {
	const gl = canvas.getContext("webgl2", {
		alpha: false,
		antialias: false,
		depth: false,
	});
	const photo = gl && compile(gl, PHOTO);
	const block = gl && compile(gl, BLOCK);
	if (!gl || !photo || !block) return null;

	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
		gl.STATIC_DRAW,
	);
	gl.enableVertexAttribArray(0);
	gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
	gl.enable(gl.BLEND);
	gl.clearColor(1, 1, 1, 1);
	// An opaque canvas is black until something is drawn.
	gl.clear(gl.COLOR_BUFFER_BIT);

	function texture(
		unit: number,
		image: HTMLImageElement | HTMLCanvasElement,
		wrap: number,
	) {
		if (!gl) return null;
		const made = gl.createTexture();
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, made);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
		gl.generateMipmap(gl.TEXTURE_2D);
		gl.texParameteri(
			gl.TEXTURE_2D,
			gl.TEXTURE_MIN_FILTER,
			gl.LINEAR_MIPMAP_LINEAR,
		);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
		return made;
	}
	const sheets: (WebGLTexture | null)[] = [];
	let headline: WebGLTexture | null = null;

	function begin({ program, at }: NonNullable<ReturnType<typeof compile>>) {
		gl?.useProgram(program);
		const names = {
			at: at("at"),
			turn: at("turn"),
			size: at("size"),
			opacity: at("opacity"),
		};
		return (p: Placed) => {
			gl?.uniform3f(names.at, p.x, p.y, p.z);
			gl?.uniform3f(names.turn, ...p.turn);
			gl?.uniform2f(names.size, p.width, p.height);
			gl?.uniform1f(names.opacity, p.opacity);
		};
	}

	return {
		paper(image: HTMLImageElement) {
			texture(1, image, gl.REPEAT);
		},
		load(index: number, image: HTMLImageElement) {
			sheets[index] = texture(0, image, gl.CLAMP_TO_EDGE);
		},
		/** A block of flat ink, drawn like a photo. */
		solid(index: number, ink: number) {
			const { canvas, context } = sheet(1, 1);
			if (!context) return;
			context.fillStyle = `rgb(${LIGHT[ink].map((share) => share * 255).join()})`;
			context.fillRect(0, 0, 1, 1);
			sheets[index] = texture(0, canvas, gl.CLAMP_TO_EDGE);
		},
		/** Cuts the headline from text on the page. Its font must have loaded. */
		cut(text: HTMLElement) {
			const type = cutType(text);
			if (!type) return null;
			headline = texture(0, type.canvas, gl.CLAMP_TO_EDGE);
			return type.box;
		},
		/** Lays the photos down in order, then the ink over them. */
		draw(
			prints: Print[],
			impressions: Impression[],
			width: number,
			height: number,
		) {
			const scale = Math.min(devicePixelRatio, 2);
			const w = Math.round(width * scale);
			const h = Math.round(height * scale);
			if (canvas.width !== w || canvas.height !== h) {
				canvas.width = w;
				canvas.height = h;
				gl.viewport(0, 0, w, h);
			}
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.activeTexture(gl.TEXTURE0);

			const place = begin(photo);
			gl.uniform2f(photo.at("view"), width, height);
			gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			for (const p of prints) {
				if (!sheets[p.sheet]) continue;
				gl.bindTexture(gl.TEXTURE_2D, sheets[p.sheet]);
				place(p);
				gl.uniform4f(photo.at("crop"), ...p.crop);
				gl.uniform1f(photo.at("dry"), Number(p.dry));
				gl.uniform2f(photo.at("grain"), p.sheet * 61, p.sheet * 37);
				gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			}

			const stamp = begin(block);
			gl.uniform2f(block.at("view"), width, height);
			gl.blendFunc(gl.DST_COLOR, gl.ZERO);
			gl.bindTexture(gl.TEXTURE_2D, headline);
			for (const p of impressions) {
				stamp(p);
				gl.uniform3f(block.at("light"), ...LIGHT[p.ink]);
				// Grain belongs to the block, so it grows and shrinks with it.
				gl.uniform2f(block.at("weave"), 16, (16 * p.height) / p.width);
				gl.uniform2f(
					block.at("grain"),
					p.ink * 0.37 + p.redraw * 0.61,
					p.redraw * 0.23,
				);
				gl.uniform3f(block.at("pull"), ...p.pull);
				gl.uniform1f(block.at("close"), p.close);
				gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			}
		},
	};
}
