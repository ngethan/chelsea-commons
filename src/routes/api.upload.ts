import { MAX_UPLOAD_BYTES } from "@/lib/photos";
import { isAdmin } from "@/lib/roles";
import { storeBlob } from "@/server/logos";
import { storageConfigured } from "@/server/storage";
import { createTRPCContext } from "@/server/trpc/init";
import { createFileRoute } from "@tanstack/react-router";

const EXTENSIONS: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/avif": "avif",
	"image/gif": "gif",
};

async function POST({ request }: { request: Request }) {
	if (!storageConfigured()) {
		return Response.json(
			{ error: "R2 storage is not configured, so uploads are off." },
			{ status: 503 },
		);
	}

	const ctx = await createTRPCContext({ headers: request.headers });
	if (!ctx.user || !isAdmin(ctx.role))
		return Response.json({ error: "Not allowed to upload." }, { status: 403 });

	const type = request.headers.get("content-type") ?? "";
	const ext = EXTENSIONS[type];
	if (!ext)
		return Response.json(
			{ error: "Only JPEG, PNG, WebP, AVIF and GIF photos can be uploaded." },
			{ status: 415 },
		);

	const tooLarge = Response.json(
		{ error: "Photos over 4.5 MB cannot be uploaded." },
		{ status: 413 },
	);
	if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES)
		return tooLarge;
	const bytes = new Uint8Array(await request.arrayBuffer());
	if (bytes.length > MAX_UPLOAD_BYTES) return tooLarge;
	if (bytes.length === 0)
		return Response.json({ error: "The photo is empty." }, { status: 400 });

	try {
		return Response.json({
			url: await storeBlob(bytes, type, ext, undefined, "writing"),
		});
	} catch (err) {
		console.error("[upload] failed", err);
		return Response.json({ error: "Upload failed." }, { status: 502 });
	}
}

export const Route = createFileRoute("/api/upload")({
	server: { handlers: { POST } },
});
