import { Volume2, VolumeX } from "lucide-react";
import { setMuted, useMuted } from "../lib/stamp";
import { cn } from "../lib/utils";

/** Turns the stamp's sound off and on. The choice is remembered. */
export function SoundToggle({
	words = false,
	className,
}: { words?: boolean; className?: string }) {
	const muted = useMuted();
	const Icon = muted ? VolumeX : Volume2;
	return (
		<button
			type="button"
			aria-label="Sound"
			aria-pressed={!muted}
			title={muted ? "Sound is off" : "Sound is on"}
			className={cn(
				"inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2.5",
				className,
			)}
			onClick={() => setMuted(!muted)}
		>
			<Icon aria-hidden="true" size={18} strokeWidth={1.5} />
			{words && (muted ? "Sound off" : "Sound on")}
		</button>
	);
}
