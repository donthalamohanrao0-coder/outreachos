"use client";

import { Activity, BarChart3, Building2, CalendarDays, Inbox, KanbanSquare, LayoutDashboard, Megaphone, Send, Settings, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = [
  ["Workspace", [["/", "Overview", LayoutDashboard], ["/command", "Command Center", Sparkles]]],
  ["Prospecting", [["/leads", "Leads", Users], ["/campaigns", "Campaigns", Megaphone]]],
  ["Outreach", [["/outreach", "Outreach", Send], ["/inbox", "Inbox", Inbox]]],
  ["Sales", [["/pipeline", "Pipeline", KanbanSquare], ["/meetings", "Meetings", CalendarDays]]],
  ["Intelligence", [["/agents", "AI Agents", Activity], ["/analytics", "Analytics", BarChart3]]],
  ["Configuration", [["/profile", "Business Profile", Building2], ["/settings", "Settings", Settings]]],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex gap-4 overflow-x-auto md:block md:space-y-4">
      {sections.map(([title, links]) => (
        <div key={title} className="flex gap-1 md:block">
          <p className="mb-1 hidden px-3 text-[11px] uppercase tracking-widest text-muted-foreground/60 md:block">{title}</p>
          {links.map(([href, label, Icon]) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href}
                className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-all duration-200 hover:translate-x-1 hover:bg-violet-500/10 hover:text-foreground ${
                  active ? "bg-gradient-to-r from-violet-500/30 to-cyan-500/5 text-foreground shadow-[inset_2px_0_0_#7c5cff,0_0_22px_-8px_#7c5cff]" : "text-muted-foreground"
                }`}>
                <Icon className="size-4" />
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
