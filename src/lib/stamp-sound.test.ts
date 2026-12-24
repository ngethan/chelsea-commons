import { expect, test } from "vitest";
import { stampSound } from "./stamp-sound";

test("the stamp is quiet, short and starts and ends in silence", () => {
	for (const rate of [44100, 48000]) {
		const sound = stampSound(rate);
		const peak = sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
		expect(peak).toBeCloseTo(0.18, 4);
		expect(sound.length / rate).toBeLessThan(0.2);
		expect(Math.abs(sound[0])).toBeLessThan(0.001);
		expect(Math.abs(sound[sound.length - 1])).toBeLessThan(0.001);
	}
});
