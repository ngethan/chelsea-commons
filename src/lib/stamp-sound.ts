/**
 * One dull knock: a rubber stamp meeting paper on a wooden desk. Made from
 * decaying tones and a little noise, so there is no file to load. The result
 * peaks at `PEAK` and has almost nothing above 2 kHz, where clicks turn harsh.
 */
const LENGTH = 0.16;
/** About -15 dB. Quiet next to a video or a call at the same volume. */
const PEAK = 0.18;

export function stampSound(rate: number): Float32Array<ArrayBuffer> {
	const sound = new Float32Array(Math.round(LENGTH * rate));
	// A fixed seed, so it is the same knock every time.
	let seed = 7;
	const hiss = () => {
		seed = (seed * 16807) % 2147483647;
		return (seed / 2147483647) * 2 - 1;
	};
	// One pole is a gentle slope, so the noise goes through it three times.
	const smooth = 1 - Math.exp((-2 * Math.PI * 1300) / rate);
	const soft = [0, 0, 0];
	let phase = 0;
	let loudest = 0;
	for (let i = 0; i < sound.length; i++) {
		const t = i / rate;
		// The desk: a low tone that sinks as it dies away.
		phase += (2 * Math.PI * (120 + 130 * Math.exp(-t / 0.016))) / rate;
		const desk = Math.sin(phase) * Math.exp(-t / 0.024);
		const wood = Math.sin(2 * Math.PI * 460 * t) * Math.exp(-t / 0.016);
		soft[0] += (hiss() - soft[0]) * smooth;
		soft[1] += (soft[0] - soft[1]) * smooth;
		soft[2] += (soft[1] - soft[2]) * smooth;
		const paper = soft[2] * Math.exp(-t / 0.011);
		// Eased at both ends, so neither one clicks.
		const edge =
			Math.min(1, t / 0.0015) * Math.min(1, (LENGTH - t) / (LENGTH * 0.3));
		sound[i] = (desk + 1.3 * wood + 13 * paper) * edge;
		loudest = Math.max(loudest, Math.abs(sound[i]));
	}
	return sound.map((v) => (v / loudest) * PEAK);
}
