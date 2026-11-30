import { db } from "@/db";
import {
	applyResendEvent,
	stillSettling,
	verifySvix,
} from "@/server/resend-webhook";
import { createFileRoute } from "@tanstack/react-router";

async function POST({ request }: { request: Request }) {
	const secret = process.env.RESEND_WEBHOOK_SECRET;
	if (!secret) {
		return Response.json(
			{ error: "RESEND_WEBHOOK_SECRET is not set, so webhooks are off." },
			{ status: 503 },
		);
	}

	const body = await request.text();
	const signed = verifySvix(
		secret,
		{
			id: request.headers.get("svix-id"),
			timestamp: request.headers.get("svix-timestamp"),
			signature: request.headers.get("svix-signature"),
		},
		body,
	);
	if (!signed) {
		return Response.json({ error: "Invalid signature." }, { status: 400 });
	}

	const event = JSON.parse(body);
	if (!(await applyResendEvent(db(), event)) && stillSettling(event)) {
		return Response.json(
			{ error: "No email with that id yet." },
			{ status: 404 },
		);
	}
	return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/resend/webhook")({
	server: { handlers: { POST } },
});
