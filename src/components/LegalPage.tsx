import type * as React from "react";
import { Navbar } from "./Navbar";
import { PageTitle } from "./PageTitle";
import { TwoCoastsFooter } from "./TwoCoastsFooter";

export function LegalPage({
	title,
	effective,
	children,
}: {
	title: string;
	effective: string;
	children: React.ReactNode;
}) {
	return (
		<div className="min-h-svh flex flex-col">
			<Navbar />
			<main className="flex-1 px-4 md:px-10 pt-14 md:pt-28 pb-20 md:pb-36">
				<PageTitle>{title}</PageTitle>
				<div className="mt-12 md:mt-24 border-t border-border pt-6 md:pt-8 grid gap-10 md:grid-cols-[1fr_2fr]">
					<p className="text-muted-foreground">Effective {effective}</p>
					<div className="flex max-w-[42rem] flex-col gap-12 text-lg leading-relaxed text-muted-foreground [&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-normal [&_strong]:text-foreground">
						{children}
					</div>
				</div>
			</main>
			<TwoCoastsFooter />
		</div>
	);
}

export function Section({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<section className="flex flex-col gap-3">
			<h2 className="text-2xl md:text-3xl leading-tight tracking-[-.03em] text-foreground">
				{title}
			</h2>
			{children}
		</section>
	);
}

export function Items({ children }: { children: React.ReactNode }) {
	return <ul className="list-disc pl-5 flex flex-col gap-1.5">{children}</ul>;
}
