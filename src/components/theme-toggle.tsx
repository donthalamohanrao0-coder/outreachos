"use client";

import { Moon, Sun } from "lucide-react";

// The class on <html> is the only state; layout.tsx restores it before the first paint.
function toggle() {
  const dark = document.documentElement.classList.toggle("dark");
  localStorage.setItem("theme", dark ? "dark" : "light");
}

export function ThemeToggle() {
  return (
    <button type="button" onClick={toggle} className="btn w-full">
      <Sun className="hidden size-4 dark:block" />
      <Moon className="size-4 dark:hidden" />
      <span className="hidden dark:inline">Light theme</span>
      <span className="dark:hidden">Dark theme</span>
    </button>
  );
}
