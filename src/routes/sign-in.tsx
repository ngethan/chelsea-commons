import { ShaderPanel } from "@/components/auth/shader-panel";
import { GoogleMark } from "@/components/google-mark";
import { Button } from "@/components/ui/button";
import {
	FloatingInput,
	FloatingPassword,
} from "@/components/ui/floating-field";
import { Separator } from "@/components/ui/separator";
import { Toaster } from "@/components/ui/toaster";
import { authClient } from "@/lib/auth-client";
import { NOT_INVITED } from "@/lib/auth-codes";
import { toast } from "@/lib/toast";
import { buildSeoTags } from "@/site-config";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";

const searchSchema = z.object({
	error: z.string().optional(),
	next: z.string().optional(),
	mode: z.enum(["create"]).optional(),
});

export const Route = createFileRoute("/sign-in")({
	validateSearch: searchSchema,
	head: () => ({
		...buildSeoTags({
			title: "Sign in | Chelsea Commons",
			description: "Sign in.",
			path: "/sign-in",
			robots: "noindex, nofollow",
		}),
		styles: [{ children: "body::after{display:none}" }],
	}),
	component: SignIn,
});

function messageFor(code: string): string {
	if (code === NOT_INVITED) {
		return "That account is not on the list.";
	}
	return "Could not sign you in. Try again.";
}

function SignIn() {
	const { error, next, mode } = Route.useSearch();
	const creating = mode === "create";
	const navigate = useNavigate();
	const [pending, setPending] = useState(false);
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [shown, setShown] = useState(false);

	useEffect(() => {
		if (!error) return;
		toast.error(messageFor(error));
		navigate({ to: "/sign-in", search: { next, mode }, replace: true });
	}, [error, next, mode, navigate]);

	async function signInWithPassword(event: React.FormEvent) {
		event.preventDefault();
		setPending(true);
		const { error: failure } = await authClient.signIn.email({
			email,
			password,
		});
		if (failure) {
			toast.error(
				failure.status === 401 || failure.status === 403
					? "That email and password do not match an account."
					: (failure.message ?? "Could not sign you in."),
			);
			setPending(false);
			return;
		}
		await navigate({ to: next ?? "/admin/contacts" });
	}

	async function createAccount(event: React.FormEvent) {
		event.preventDefault();
		if (password !== confirm) {
			toast.error("The passwords do not match.");
			return;
		}
		setPending(true);
		const { error: failure } = await authClient.signUp.email({
			name: name.trim(),
			email,
			password,
		});
		if (failure) {
			toast.error(
				failure.code === NOT_INVITED || failure.status === 403
					? messageFor(NOT_INVITED)
					: failure.status === 422
						? "There is already an account for that address. Sign in instead."
						: (failure.message ?? "Could not make the account."),
			);
			setPending(false);
			return;
		}
		await navigate({ to: next ?? "/admin/contacts" });
	}

	async function signInWithGoogle() {
		setPending(true);
		const { error: failure } = await authClient.signIn.social({
			provider: "google",
			callbackURL: next ?? "/admin/contacts",
			errorCallbackURL: "/sign-in",
		});
		if (failure) {
			toast.error(failure.message ?? "Could not sign you in.");
			setPending(false);
		}
	}

	return (
		<>
			<div className="relative z-10 grid h-dvh grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
				<div className="flex min-h-0 flex-col overflow-y-auto px-6 py-8 sm:px-12">
					<Link
						to="/"
						className="self-start font-serif text-[13px] uppercase tracking-[0.22em] no-underline"
					>
						Chelsea Commons
					</Link>

					<div className="flex flex-1 items-center justify-center">
						<div className="w-full max-w-[440px] pb-10">
							<h1 className="font-serif text-[42px] leading-[1.05] tracking-[-0.015em]">
								{creating ? "Make an account." : "Welcome back."}
							</h1>
							<p className="mt-3 text-[14px] text-muted-foreground">
								{creating
									? "For an address that has been let in."
									: "Pick up the fleet where you left it."}
							</p>

							<div className="mt-8 flex flex-col gap-4">
								<Button
									type="button"
									variant="outline"
									onClick={signInWithGoogle}
									disabled={pending}
									className="h-11 w-full"
								>
									<GoogleMark className="size-[18px] shrink-0" />
									Continue with Google
								</Button>

								<div className="flex items-center gap-3">
									<Separator className="flex-1" />
									<span className="text-[10.5px] uppercase tracking-[0.09em] text-muted-foreground">
										or
									</span>
									<Separator className="flex-1" />
								</div>

								<form
									onSubmit={creating ? createAccount : signInWithPassword}
									className="flex flex-col gap-3"
								>
									{creating && (
										<FloatingInput
											label="Name"
											name="name"
											autoComplete="name"
											required
											value={name}
											onChange={(e) => setName(e.target.value)}
										/>
									)}
									<FloatingInput
										label="Email"
										type="email"
										name="email"
										autoComplete="email"
										required
										value={email}
										onChange={(e) => setEmail(e.target.value)}
									/>
									<FloatingPassword
										label="Password"
										name="password"
										autoComplete={
											creating ? "new-password" : "current-password"
										}
										required
										minLength={creating ? 8 : undefined}
										value={password}
										onChange={(e) => setPassword(e.target.value)}
										shown={shown}
										onShownChange={setShown}
									/>
									{creating && (
										<FloatingPassword
											label="Confirm password"
											name="confirm"
											autoComplete="new-password"
											required
											minLength={8}
											value={confirm}
											onChange={(e) => setConfirm(e.target.value)}
											error={
												confirm && confirm !== password
													? "Does not match."
													: null
											}
											shown={shown}
											onShownChange={setShown}
										/>
									)}
									<Button
										type="submit"
										disabled={pending}
										className="mt-1 h-11 w-full"
									>
										{creating
											? pending
												? "Making it"
												: "Make an account"
											: pending
												? "Signing in"
												: "Sign in"}
									</Button>
								</form>

								<p className="text-center text-[13px] text-muted-foreground">
									{creating ? "Already have one? " : "No account yet? "}
									<Link
										to="/sign-in"
										search={{ next, mode: creating ? undefined : "create" }}
										className="text-foreground"
									>
										{creating ? "Sign in" : "Make one"}
									</Link>
								</p>
							</div>
						</div>
					</div>
				</div>
				<div className="relative hidden h-full lg:block">
					<ArtworkPanel />
				</div>
			</div>
			<Toaster />
		</>
	);
}

function ArtworkPanel() {
	const [wide, setWide] = useState(false);

	useEffect(() => {
		const query = window.matchMedia("(min-width: 1024px)");
		const sync = () => setWide(query.matches);
		sync();
		query.addEventListener("change", sync);
		return () => query.removeEventListener("change", sync);
	}, []);

	if (!wide) return null;

	return <ShaderPanel />;
}
