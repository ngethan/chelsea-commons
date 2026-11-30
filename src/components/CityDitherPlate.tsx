import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { ShaderBoundary } from "./shader-boundary";

const ImageDithering = lazy(() =>
	import("@paper-design/shaders-react").then((m) => ({
		default: m.ImageDithering,
	})),
);

export const DITHER_BACK = "#2b2b2b";

const decodedImages = new Map<string, Promise<HTMLImageElement>>();

export function loadCityImage(src: string): Promise<HTMLImageElement> {
	const existing = decodedImages.get(src);
	if (existing) return existing;

	const pending = new Promise<HTMLImageElement>((resolve) => {
		const img = new Image();
		img.decoding = "async";
		const done = () => resolve(img);
		img.addEventListener("load", done, { once: true });
		img.addEventListener("error", done, { once: true });
		img.src = src;
		img.decode().then(done, () => {});
	});

	decodedImages.set(src, pending);
	return pending;
}

export function CityDitherPlate({
	image,
	alt,
	className = "",
	focusX = 0.5,
	focusY = 0.5,
}: {
	image: string;
	alt: string;
	className?: string;
	focusX?: number;
	focusY?: number;
}) {
	const [element, setElement] = useState<HTMLImageElement | null>(null);
	const [box, setBox] = useState<{ w: number; h: number } | null>(null);
	const boxRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		let cancelled = false;
		loadCityImage(image).then((img) => {
			if (!cancelled) setElement(img);
		});
		return () => {
			cancelled = true;
		};
	}, [image]);

	useEffect(() => {
		const el = boxRef.current;
		if (!el) return;
		const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	const offset = useMemo(() => {
		const w = element?.naturalWidth ?? 0;
		const h = element?.naturalHeight ?? 0;
		if (!w || !h || !box?.w || !box?.h) return { x: 0, y: 0 };

		const imageAspect = w / h;
		const boxAspect = box.w / box.h;
		const centre = (focus: number, visible: number) => {
			const half = visible / 2;
			return Math.min(1 - half, Math.max(half, focus));
		};

		if (imageAspect > boxAspect) {
			return { x: 0.5 - centre(focusX, boxAspect / imageAspect), y: 0 };
		}
		return { x: 0, y: 0.5 - centre(focusY, imageAspect / boxAspect) };
	}, [element, box, focusX, focusY]);

	const fallback = (
		<img
			src={image}
			alt={alt}
			className="absolute inset-0 h-full w-full object-cover"
			style={{ filter: "contrast(1.15) saturate(1.1)" }}
		/>
	);

	return (
		<div
			ref={boxRef}
			className={`absolute inset-0 overflow-hidden ${className}`}
		>
			{element ? (
				<ShaderBoundary fallback={fallback}>
					<Suspense fallback={null}>
						<div className="absolute inset-0 animate-in fade-in duration-500">
							<ImageDithering
								image={element}
								colorBack={DITHER_BACK}
								originalColors={true}
								inverted={false}
								type="random"
								size={1}
								colorSteps={5}
								scale={1}
								fit="cover"
								offsetX={offset.x}
								offsetY={offset.y}
								speed={0}
								minPixelRatio={1}
								maxPixelCount={1920 * 1080}
								style={{
									width: "100%",
									height: "100%",
									position: "absolute",
									inset: 0,
								}}
							/>
						</div>
					</Suspense>
				</ShaderBoundary>
			) : null}
		</div>
	);
}
