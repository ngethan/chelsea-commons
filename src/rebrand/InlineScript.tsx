/** Runs a function where it stands in the document, before what follows is painted. */
export function InlineScript({ code }: { code: string }) {
	return (
		<script
			// A function's source text differs between server and client builds.
			suppressHydrationWarning
			// biome-ignore lint/security/noDangerouslySetInnerHtml: only our own functions, no dynamic input
			dangerouslySetInnerHTML={{ __html: code }}
		/>
	);
}
