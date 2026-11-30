import { ShaderBoundary } from "@/components/shader-boundary";
import { Suspense, lazy } from "react";

const Dithering = lazy(() =>
	import("@paper-design/shaders-react").then((m) => ({ default: m.Dithering })),
);

const SHADER_BACK = "#232323";
const SHADER_FRONT = "#e98663";

export function ShaderPanel() {
	return (
		<div className="relative h-full w-full overflow-hidden bg-panel">
			<ShaderBoundary fallback={null}>
				<Suspense fallback={null}>
					<Dithering
						style={{
							width: "100%",
							height: "100%",
							position: "absolute",
							inset: 0,
						}}
						className="motion-reduce:[animation-play-state:paused]"
						colorBack={SHADER_BACK}
						colorFront={SHADER_FRONT}
						shape="warp"
						type="4x4"
						size={2}
						scale={0.9}
						speed={0.16}
					/>
				</Suspense>
			</ShaderBoundary>

			<div className="scanlines" aria-hidden />
			<div className="grain-overlay" aria-hidden />

			<div
				aria-hidden
				className="pointer-events-none absolute inset-y-0 left-0 z-[3] w-32 bg-gradient-to-r from-background to-transparent"
			/>
		</div>
	);
}
