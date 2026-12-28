import { signIn } from "@/app/actions";
import { FadeIn, Submit } from "@/components/client";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  return (
    <main className="grid flex-1 place-items-center p-4">
      <div className="w-full max-w-sm">
        <FadeIn>
          <div className="card space-y-5 shadow-[0_0_80px_-20px_#7c5cff]">
            <div>
              <h1 className="gradient-text text-3xl font-semibold">OutreachOS</h1>
              <p className="text-sm text-muted-foreground">Your AI-powered client acquisition engine</p>
            </div>
            <ThemeToggle />
            {!configured && <p className="text-sm text-amber-700 dark:text-amber-300">Add your Supabase URL and publishable key to .env.local, then restart.</p>}
            {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Wrong email or password.</p>}
            <form action={signIn} className="space-y-3">
              <input className="input" name="email" type="email" placeholder="Email" aria-label="Email" required />
              <input className="input" name="password" type="password" placeholder="Password" aria-label="Password" required />
              <Submit className="btn btn-primary w-full">Sign in</Submit>
            </form>
          </div>
        </FadeIn>
      </div>
    </main>
  );
}
