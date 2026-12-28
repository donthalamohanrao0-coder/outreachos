import { signOut } from "@/app/actions";
import { FadeIn, Submit } from "@/components/client";
import { Nav } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-5 border-b bg-[var(--sidebar-fill)] p-4 backdrop-blur md:sticky md:top-0 md:h-screen md:w-60 md:overflow-y-auto md:border-r md:border-b-0">
        <p className="flex items-center gap-2 px-2 text-lg font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 text-sm font-bold text-white shadow-[0_0_22px_-4px_#7c5cff]">O</span>
          <span className="gradient-text">OutreachOS</span>
        </p>
        <Nav />
        <div className="flex gap-2 md:mt-auto md:flex-col">
          <ThemeToggle />
          <form action={signOut}>
            <Submit className="btn w-full">Sign out</Submit>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <FadeIn>{children}</FadeIn>
      </main>
    </div>
  );
}
