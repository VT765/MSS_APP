import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { fmtDate, todayIST } from "../lib/format";
import { LogoMark } from "./LogoMark";

const greeting = () => {
  const h = Number(new Date().toLocaleString("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Branded blue header for the home screens: logo, company, greeting and a short summary */
export function HomeHeader({ name, profilePath, children }: { name: string; profilePath: string; children?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe relative overflow-hidden rounded-b-[28px] bg-gradient-to-br from-[#1E3A8A] via-[#1F3F9A] to-[#2C52C2] pb-12 text-white">
      {/* large faint logo as a background design */}
      <LogoMark className="pointer-events-none absolute -right-10 -top-6 h-52 w-auto text-white opacity-[0.07]" />
      <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-white/[0.05]" aria-hidden />

      <div className="relative px-4 pt-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">
            <LogoMark className="h-6 w-auto text-[#1E3A8A]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-bold leading-tight">Maruti Sales &amp; Service</div>
            <div className="text-xs text-white/75">{fmtDate(todayIST())}</div>
          </div>
          <button
            type="button"
            onClick={() => navigate(profilePath)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold ring-1 ring-white/25 hover:bg-white/25 active:bg-white/30"
            aria-label="My profile"
          >
            {initials(name)}
          </button>
        </div>

        <div className="mt-5">
          <p className="text-sm text-white/75">{greeting()},</p>
          <h1 className="text-2xl font-bold leading-tight">{name.split(" ")[0]}</h1>
          {children && <div className="mt-2 text-sm text-white/85">{children}</div>}
        </div>
      </div>
    </header>
  );
}
