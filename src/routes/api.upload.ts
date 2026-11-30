import { isAdmin } from "@/lib/roles";
import { createTRPCContext } from "@/server/trpc/init";
import { createFileRoute } from "@tanstack/react-router";
import { type HandleUploadBody, handleUpload } from "@vercel/blob/client";

const MAX_BYTES = 25_000_000;

const TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/avif",
	"image/gif",
];

async function POST({ request }: { request: Request }) {
	if (!process.env.BLOB_READ_WRITE_TOKEN) {
		return Response.json(
			{ error: "BLOB_READ_WRITE_TOKEN is not set, so uploads are off." },
			{ status: 503 },
		);
	}

	const body = (await request.json().catch(() => null)) as HandleUploadBody;
	if (!body) return Response.json({ error: "Bad request." }, { status: 400 });

	try {
		const result = await handleUpload({
			body,
			request,
			onBeforeGenerateToken: async () => {
				const ctx = await createTRPCContext({ headers: request.headers });
				if (!ctx.user || !isAdmin(ctx.role)) {
					throw new Error("Not allowed to upload.");
				}
				return {
					allowedContentTypes: TYPES,
					maximumSizeInBytes: MAX_BYTES,
					addRandomSuffix: true,
				};
			},
			onUploadCompleted: async () => {},
		});

		return Response.json(result);
	} catch (err) {
		const message = err instanceof Error ? err.message : "Upload failed.";
		console.error("[upload] failed", err);
		return Response.json({ error: message }, { status: 400 });
	}
}

export const Route = createFileRoute("/api/upload")({
	server: { handlers: { POST } },
});
