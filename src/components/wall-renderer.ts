// Each print is a strip of 48 quads on the inside of a cylinder.
// Mercator correction keeps the horizontal and vertical magnification equal.
const vertex = `#version 300 es
uniform vec2 viewport;
uniform vec4 printBox;
uniform float radius, turn, row;
out vec2 uv;
out float light;
void main() {
  vec2 point = vec2(float(gl_VertexID / 2) / 48., float(gl_VertexID % 2)) - .5;
  uv = point * vec2(printBox.w, -1.) + .5;
  float local = point.x * printBox.y;
  float angle = clamp((printBox.x + local*cos(turn))/radius, -1.48, 1.48);
  float z = cos(angle);
  float depth = z + local*sin(turn)/radius;
  float x = radius*asinh(tan(angle))*z;
  gl_Position = vec4(2.*vec2(x, row + point.y*printBox.z)/viewport, 0., depth);
  light = 1. - .05*(1.-z) - .25*sin(turn);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
in vec2 uv;
in float light;
out vec4 color;
void main() {
  color = vec4(texture(photo, uv).rgb * light, 1.);
}`;

function load(id: number) {
	const image = new Image();
	image.src = `/orbit/${id}.webp`;
	return image
		.decode()
		.then(() => image)
		.catch(() => null);
}

export function mountWall(
	root: HTMLDivElement,
	ids: number[],
	ready: (value: boolean) => void,
) {
	const canvas = root.querySelector("canvas");
	const gl = canvas?.getContext("webgl2", { depth: false, antialias: true });
	if (!canvas || !gl) return null;
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) return null;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		gl.deleteShader(shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		gl.deleteProgram(program);
		return null;
	}
	gl.useProgram(program);
	const viewport = gl.getUniformLocation(program, "viewport");
	const box = gl.getUniformLocation(program, "printBox");
	const radius = gl.getUniformLocation(program, "radius");
	const row = gl.getUniformLocation(program, "row");
	const turn = gl.getUniformLocation(program, "turn");
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const prints: {
		texture: WebGLTexture;
		rank: number;
		lane: number;
		mobileX: number;
		x: number;
		width: number;
		height: number;
		crop: number;
	}[] = [];
	let length = 0;
	const lanes = [0, 0];
	let unit = 1;
	let visible = false;
	let disposed = false;
	let paused = false;
	let frame = 0;
	let last = 0;
	let time = 0;
	let offset = 0;
	let velocity = 0;
	let pointer: PointerEvent | null = null;

	const request = () => {
		if (!disposed && visible && prints.length && !frame)
			frame = requestAnimationFrame(draw);
	};
	const draw = (now: number) => {
		frame = 0;
		const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
		last = now;
		const still = reduced.matches;
		if (still) {
			time = 2;
			offset = velocity = 0;
		} else if (!paused && !pointer) {
			time += dt;
			velocity *= Math.exp(-3.6 * dt);
			offset += (velocity - 0.14 * Math.min(1, Math.max(0, time - 1))) * dt;
		}
		const scroll = still
			? 0
			: Math.min(1, Math.max(0, window.scrollY / root.clientHeight));
		const width = root.clientWidth / unit;
		const height = root.clientHeight / unit;
		const mobile = root.clientWidth < 700;
		const r = width / ((mobile ? 2.5 : 3.4) * (1 - 0.88 * scroll));
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.uniform2f(viewport, width, height);
		gl.uniform1f(radius, r);
		const visibleArc = r * Math.atan(Math.sinh(width / (2 * r)));
		// Draw the opening print last, with its neighbours unfolding behind it.
		for (const print of prints) {
			const rank = print.rank;
			const span = mobile ? lanes[print.lane] : length;
			let x = (mobile ? print.mobileX : print.x) + offset;
			x -= span * Math.round(x / span);
			if (Math.abs(x) > visibleArc + print.width / 2) continue;
			const progress = Math.min(
				1,
				Math.max(0, (time - 0.08 - 0.036 * rank) / 1.14),
			);
			const fan = 1 - (1 - progress) ** 4;
			if (rank && !fan) continue;
			const scale = rank ? fan : 0.48 + 0.52 * fan;
			const y = mobile ? (print.lane - 0.5) * (print.height + 0.068) : 0;
			gl.uniform1f(row, y * fan);
			gl.uniform1f(
				turn,
				rank ? 0.7 * (1 - fan) : 1.55 * Math.max(0, 1 - time / 0.54) ** 3,
			);
			gl.uniform4f(
				box,
				x * scale,
				print.width * scale,
				print.height * scale,
				print.crop,
			);
			gl.bindTexture(gl.TEXTURE_2D, print.texture);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 98);
		}
		if (!still && !paused && !pointer) request();
	};
	const resize = () => {
		const w = root.clientWidth;
		const h = root.clientHeight;
		unit =
			w < 700 ? Math.min(w * 0.24, h * 0.245) : Math.min(w * 0.085, h * 0.33);
		const dpr = Math.min(devicePixelRatio, 2);
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		request();
	};
	const observer = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		last = 0;
		request();
	});
	observer.observe(root);
	const size = new ResizeObserver(resize);
	size.observe(root);

	const start = (event: PointerEvent) => {
		if (!event.isPrimary || event.button || reduced.matches) return;
		root.setPointerCapture(event.pointerId);
		pointer = event;
		time = 2;
		velocity = 0;
	};
	const move = (event: PointerEvent) => {
		if (!pointer || pointer.pointerId !== event.pointerId) return;
		const delta = (event.clientX - pointer.clientX) / unit;
		const dt = Math.max(8, event.timeStamp - pointer.timeStamp);
		offset += delta;
		velocity +=
			(Math.max(-10, Math.min(10, (delta * 1000) / dt)) - velocity) *
			(1 - Math.exp(-dt / 50));
		pointer = event;
		request();
	};
	const end = (event: PointerEvent) => {
		if (pointer?.pointerId !== event.pointerId) return;
		if (
			event.timeStamp - pointer.timeStamp > 90 ||
			event.type === "pointercancel"
		)
			velocity = 0;
		pointer = null;
		last = 0;
		request();
	};
	const events = new AbortController();
	const options = { signal: events.signal };
	root.addEventListener("pointerdown", start, options);
	root.addEventListener("pointermove", move, options);
	root.addEventListener("lostpointercapture", end, options);
	root.addEventListener("pointercancel", end, options);
	reduced.addEventListener("change", request, options);
	window.addEventListener("scroll", request, options);
	canvas.addEventListener(
		"webglcontextlost",
		() => {
			ready(false);
			dispose();
		},
		options,
	);
	const dispose = () => {
		disposed = true;
		cancelAnimationFrame(frame);
		observer.disconnect();
		size.disconnect();
		events.abort();
		for (const print of prints) gl.deleteTexture(print.texture);
		gl.deleteProgram(program);
	};

	Promise.all(ids.map(load)).then((images) => {
		if (disposed) return;
		for (const image of images) {
			if (!image) continue;
			const texture = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, texture);
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				image,
			);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			gl.texParameteri(
				gl.TEXTURE_2D,
				gl.TEXTURE_MIN_FILTER,
				gl.LINEAR_MIPMAP_LINEAR,
			);
			gl.generateMipmap(gl.TEXTURE_2D);
			const aspect = image.width / image.height;
			const height = aspect > 1.3 ? 0.91 : 1;
			const crop = Math.min(1, 1.46 / aspect);
			const width = height * aspect * crop;
			const lane = prints.length % 2;
			prints.push({
				lane,
				mobileX: lanes[lane] + width / 2,
				texture,
				rank: prints.length,
				x: length + width / 2,
				width,
				height,
				crop,
			});
			lanes[lane] += width + 0.068;
			length += width + 0.068;
		}
		if (!prints.length) return;
		const center = prints[0].x;
		for (const print of prints) {
			print.x -= center;
			print.mobileX -= print.lane ? 0 : center;
			print.rank = Math.min(print.rank, prints.length - print.rank);
		}
		prints.sort((a, b) => b.rank - a.rank);
		ready(true);
		request();
	});
	return {
		dispose,
		pause(value: boolean) {
			paused = value;
			time = 2;
			last = velocity = 0;
			request();
		},
	};
}
