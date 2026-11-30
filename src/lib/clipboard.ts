import { toast } from "@/lib/toast";

export async function copyText(text: string, done = "Copied.") {
	try {
		await navigator.clipboard.writeText(text);
		toast.success(done);
	} catch {
		toast.error(`Could not copy. ${text}`);
	}
}
