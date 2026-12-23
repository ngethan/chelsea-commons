// A triangle strip across the paper. The long edges follow the same bow,
// with a slight twist so the reflection travels diagonally across a print.
const vertex = `#version 300 es
uniform vec2 viewport;
uniform vec4 rect;
uniform vec4 pose;
uniform vec3 light;
out vec2 local;
out vec3 normal;
mat2 rotate(float a) {
	float c = cos(a), s = sin(a);
	return mat2(c,s,-s,c);
}
void main() {
	vec2 uv = vec2(float(gl_VertexID / 2) / 24., float(gl_VertexID % 2)) - .5;
	local = uv * (rect.zw + light.z);
	vec2 p = local / rect.zw;
	float bend = pose.w;
	vec3 v = vec3(local, rect.z * bend * (p.x*p.x + .28*p.x*p.y));
	normal = vec3(-bend*(2.*p.x+.28*p.y), -.28*bend*p.x*rect.z/rect.w, 1.);
	mat2 yaw = rotate(pose.x), pitch = rotate(pose.y), roll = rotate(pose.z);
	v.xz = yaw * v.xz;
	v.yz = pitch * v.yz;
	v.xy = roll * v.xy;
	normal.xz = yaw * normal.xz;
	normal.yz = pitch * normal.yz;
	normal.xy = roll * normal.xy;
	float w = 1. - v.z / 920.;
	vec2 screen = rect.xy * w + v.xy;
	screen.y += light.z * .19;
	gl_Position = vec4(screen * vec2(2.,-2.) / viewport, 0., w);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec4 rect;
uniform vec3 light;
uniform vec2 crop;
in vec2 local;
in vec3 normal;
out vec4 color;
void main() {
	vec2 edge = abs(local) - rect.zw * .5;
	float d = max(edge.x, edge.y);
	if (light.z > 0.) {
		vec2 shadow = 1. - smoothstep(vec2(-.5), vec2(.5), edge/light.z);
		color = vec4(0.,0.,0.,light.x*.21*shadow.x*shadow.y);
		return;
	}
	float aa = max(.45, fwidth(d)*.65 + light.y);
	float alpha = light.x * (1.-smoothstep(-aa,aa,d));
	float rim = clamp(rect.z*.023, 1.7, 5.);
	vec2 uv = local / (rect.zw - 2.*rim) * crop + .5;
	vec3 ink = texture(photo, uv, light.y).rgb;
	vec3 n = normalize(normal);
	vec3 paper = vec3(.995,.992,.98);
	vec3 face = mix(ink, paper, smoothstep(-rim-aa,-rim+aa,d));
	if (n.z < 0.) {
		face = paper * (.91 - .052*n.x + .04*n.y);
	}
	// A long softbox reflected across the curved emulsion.
	float shine = dot(normalize(vec3(n.x,n.y*.5,n.z)), normalize(vec3(-.42,-.12,1.)));
	face += (1.-face) * .27 * pow(max(shine,0.), 110.);
	face *= 1. - .13*smoothstep(-1.1,0.,d);
	color = vec4(face, alpha);
}`;

interface Print {
	x: number;
	y: number;
	width: number;
	height: number;
	u: number;
	v: number;
	yaw: number;
	pitch: number;
	roll: number;
	bend: number;
	opacity: number;
	blur: number;
}

export function createOrbit(
	canvas: HTMLCanvasElement,
	cards: HTMLImageElement[],
) {
	const gl = canvas.getContext("webgl2", { depth: false, antialias: false });
	if (!gl) return;
	const program = gl.createProgram();
	if (!program) return;
	for (const [type, source] of [
		[gl.VERTEX_SHADER, vertex],
		[gl.FRAGMENT_SHADER, fragment],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) {
			gl.deleteProgram(program);
			return;
		}
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		gl.deleteShader(shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		console.warn(gl.getProgramInfoLog(program));
		gl.deleteProgram(program);
		return;
	}
	gl.useProgram(program);
	gl.enable(gl.BLEND);
	gl.blendFuncSeparate(
		gl.SRC_ALPHA,
		gl.ONE_MINUS_SRC_ALPHA,
		gl.ONE,
		gl.ONE_MINUS_SRC_ALPHA,
	);
	const viewport = gl.getUniformLocation(program, "viewport");
	const rect = gl.getUniformLocation(program, "rect");
	const pose = gl.getUniformLocation(program, "pose");
	const light = gl.getUniformLocation(program, "light");
	const crop = gl.getUniformLocation(program, "crop");
	const textures = cards.map(() => gl.createTexture());
	const uploaded: string[] = [];
	return {
		resize(width: number, height: number) {
			const ratio = Math.min(2, devicePixelRatio);
			if (
				canvas.width !== Math.round(width * ratio) ||
				canvas.height !== Math.round(height * ratio)
			) {
				canvas.width = Math.round(width * ratio);
				canvas.height = Math.round(height * ratio);
				gl.viewport(0, 0, canvas.width, canvas.height);
			}
			gl.uniform2f(viewport, width, height);
			for (const [i, image] of cards.entries()) {
				if (
					!image.complete ||
					!image.naturalWidth ||
					uploaded[i] === image.currentSrc
				)
					continue;
				gl.bindTexture(gl.TEXTURE_2D, textures[i]);
				gl.texParameteri(
					gl.TEXTURE_2D,
					gl.TEXTURE_MIN_FILTER,
					gl.LINEAR_MIPMAP_LINEAR,
				);
				gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
				gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
				gl.texImage2D(
					gl.TEXTURE_2D,
					0,
					gl.RGBA,
					gl.RGBA,
					gl.UNSIGNED_BYTE,
					image,
				);
				gl.generateMipmap(gl.TEXTURE_2D);
				uploaded[i] = image.currentSrc;
			}
		},
		clear() {
			gl.clear(gl.COLOR_BUFFER_BIT);
		},
		draw(i: number, print: Print) {
			const {
				x,
				y,
				width: w,
				height: h,
				u,
				v,
				yaw,
				pitch,
				roll,
				bend,
				opacity,
				blur,
			} = print;
			if (!uploaded[i]) return;
			gl.bindTexture(gl.TEXTURE_2D, textures[i]);
			gl.uniform4f(rect, x, y, w * u, h * v);
			gl.uniform2f(crop, u, v);
			gl.uniform4f(pose, yaw, pitch, roll, bend);
			gl.uniform3f(light, opacity, blur, w * 0.24);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 50);
			gl.uniform3f(light, opacity, blur, 0);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 50);
		},
		dispose() {
			for (const texture of textures) gl.deleteTexture(texture);
			gl.deleteProgram(program);
		},
	};
}
