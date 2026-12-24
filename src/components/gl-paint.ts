const VERTEX = `
attribute vec2 corner;
varying vec2 uv;
uniform vec4 place;
void main() {
	uv = vec2(corner.x, 1.0 - corner.y);
	gl_Position = vec4((place.xy + corner * place.zw) * 2.0 - 1.0, 0.0, 1.0);
}`;

/** One rectangle and the shader that paints it, or null without WebGL. */
export function glPaint(canvas: HTMLCanvasElement, fragment: string) {
	const gl = canvas.getContext("webgl", { antialias: false, depth: false });
	const program = gl?.createProgram();
	if (!gl || !program) return null;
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
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
	gl.useProgram(program);

	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ARRAY_BUFFER,
		new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
		gl.STATIC_DRAW,
	);
	const corner = gl.getAttribLocation(program, "corner");
	gl.enableVertexAttribArray(corner);
	gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
	const at = (name: string) => gl.getUniformLocation(program, name);
	const place = at("place");
	gl.uniform4f(place, 0, 0, 1, 1);

	gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
	let units = 0;
	return {
		gl,
		at,
		/** Uploads an image, returning the texture unit it is on. */
		load(image: TexImageSource) {
			const unit = units++;
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
			gl.texImage2D(
				gl.TEXTURE_2D,
				0,
				gl.RGBA,
				gl.RGBA,
				gl.UNSIGNED_BYTE,
				image,
			);
			for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
				gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			return unit;
		},
		/** Draws over a part of the canvas: left, bottom, width, height, from 0 to 1. */
		draw(x = 0, y = 0, width = 1, height = 1) {
			gl.uniform4f(place, x, y, width, height);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		},
	};
}
