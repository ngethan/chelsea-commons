import { useSyncExternalStore } from "react";
import { stampSound } from "./stamp-sound";

/**
 * The stamp behind RSVP: a sound, and the words "You're next" in ink. The link
 * itself opens the form. Nothing here can hold it up or stop it: the calls
 * never throw, never wait and never touch the click.
 */
const MUTED = "cc-muted";
/** How long the ink stays once somebody can see it, and takes to go. */
const STAY = 1300;
const DRY = 700;
const INK = "/print/stamp.webp";

let muted: boolean | undefined;
const listeners = new Set<() => void>();

function isMuted() {
	if (muted === undefined)
		try {
			muted = localStorage.getItem(MUTED) === "1";
		} catch {
			muted = false;
		}
	return muted;
}

export function setMuted(next: boolean) {
	muted = next;
	try {
		localStorage.setItem(MUTED, next ? "1" : "0");
	} catch {
		// Private windows can refuse. It still holds until the page closes.
	}
	for (const listener of listeners) listener();
	// Turning it on answers with the sound itself.
	knock();
}

export function useMuted() {
	return useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		isMuted,
		() => false,
	);
}

let speaker: { context: AudioContext; sound: AudioBuffer } | undefined;

/** Gets sound and ink ready as a finger comes down, so the click has no wait. */
export function readyStamp() {
	try {
		new Image().src = INK;
		if (speaker || isMuted()) return;
		const context = new AudioContext();
		const samples = stampSound(context.sampleRate);
		const sound = context.createBuffer(1, samples.length, context.sampleRate);
		sound.copyToChannel(samples, 0);
		speaker = { context, sound };
	} catch {
		// No sound here. The rest still works.
	}
}

/** The sound alone. Browsers only allow one that answers a click. */
export function knock() {
	if (isMuted()) return;
	readyStamp();
	if (!speaker) return;
	try {
		const { context, sound } = speaker;
		if (context.state !== "running") context.resume().catch(() => {});
		const source = context.createBufferSource();
		source.buffer = sound;
		source.connect(context.destination);
		source.start();
	} catch {
		// As above.
	}
}

/** Resolves after `ms` with this tab in view: the form opens in another one. */
async function seen(ms: number) {
	do {
		if (document.hidden)
			await new Promise((shown) =>
				document.addEventListener("visibilitychange", shown, { once: true }),
			);
		await new Promise((passed) => setTimeout(passed, ms));
	} while (document.hidden);
}

let ink: HTMLImageElement | undefined;

/** The sound, and the ink across the page. It waits for you to come back. */
export function stamp({ currentTarget }: { currentTarget: Element }) {
	knock();
	ink?.remove();
	const mark = new Image();
	ink = mark;
	mark.src = INK;
	mark.alt = "";
	mark.className = "stamp";
	if (currentTarget.closest(".on-blue")) mark.classList.add("white");
	document.body.append(mark);
	seen(STAY).then(() => {
		mark.classList.add("dry");
		setTimeout(() => mark.remove(), DRY);
	});
}
