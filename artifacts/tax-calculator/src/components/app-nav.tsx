import { useLocation, Link } from "wouter";
import { Calculator, Search, GitBranch, Map } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { path: "/",         label: "Calculator",   icon: Calculator },
  { path: "/research", label: "Research",      icon: Search },
  { path: "/tracker",  label: "Tracker",       icon: GitBranch },
  { path: "/mapper",   label: "Section Map",   icon: Map },
];

export function AppNav() {
  const [location] = useLocation();
  return (
    <nav className="border-b bg-muted/20 sticky top-16 z-30 w-full">
      <div className="w-full max-w-[1600px] mx-auto flex h-10 items-center gap-0.5 px-4 sm:px-6 overflow-x-auto no-scrollbar">
        {LINKS.map(({ path, label, icon: Icon }) => {
          const active = path === "/" ? location === "/" : location.startsWith(path);
          return (
            <Link key={path} href={path} className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap",
                active
                  ? "bg-background text-primary shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/60"
              )}>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
