"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ClipboardList,
  FilePlus2,
  History,
  LayoutDashboard,
  LogIn,
  Package,
  QrCode,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";

const NAV_LINKS = [
  { href: "/doctor", label: "Doctor", icon: LayoutDashboard },
  { href: "/prescriptions/new", label: "New Rx", icon: FilePlus2 },
  { href: "/patient", label: "Patient", icon: UserCheck },
  { href: "/pharmacy", label: "Pharmacy", icon: ClipboardList },
  { href: "/pharmacy/inventory", label: "Inventory", icon: Package },
  { href: "/pharmacy/verify", label: "Verify Batch", icon: QrCode },
  { href: "/admin/rules", label: "Rules", icon: SlidersHorizontal },
  { href: "/admin/audit", label: "Audit Logs", icon: History },
];

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [storageMode, setStorageMode] = useState("local-seed-fallback");
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setUser(data.user || null);
        if (data.storageMode) setStorageMode(data.storageMode);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  const handleQuickRoleSwitch = async (role) => {
    if (!role) return;
    setSwitching(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        const dest =
          role === "DOCTOR"
            ? "/doctor"
            : role === "PATIENT"
              ? "/patient"
              : role === "PHARMACY"
                ? "/pharmacy"
                : "/admin/rules";
        router.push(dest);
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  };

  const handleResetDemo = async () => {
    setSwitching(true);
    try {
      await fetch("/api/demo/reset", { method: "POST" });
      router.refresh();
      window.location.reload();
    } finally {
      setSwitching(false);
    }
  };

  return (
    <>
      {/* Mandatory Medical Prototype Disclaimer Banner */}
      <div className="bg-[#091a30] text-slate-100 border-b border-slate-700/80 px-4 py-1.5 text-xs no-print">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>
              <strong className="text-amber-300">DEMONSTRATION SYSTEM:</strong> Uses a demo drug dataset. This prototype is for demonstration purposes and does not replace professional medical advice.
            </span>
          </div>
          <span className="text-[11px] text-slate-300 hidden md:inline">
            Mode: {storageMode === "postgresql+prisma" ? "PostgreSQL (Prisma)" : "Local Demo Dataset"}
          </span>
        </div>
      </div>

      {/* Primary Enterprise Healthcare Header */}
      <header className="sticky top-0 z-30 bg-[#0F2744] text-white shadow-sm border-b border-slate-800 no-print">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight">RxGuard</span>
                <span className="rounded bg-teal-500/20 border border-teal-400/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-teal-200">
                  Safety Prototype
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-none">
                Safety-Validated Prescriptions &amp; Dispensing
              </p>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="flex flex-wrap items-center gap-1">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname?.startsWith(item.href + "/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-white/15 text-white border border-white/20"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Quick Role Switcher & Demo Reset */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Switch Demo Role"
              disabled={switching}
              value={user?.role || ""}
              onChange={(e) => handleQuickRoleSwitch(e.target.value)}
              className="rounded-md border border-slate-600 bg-[#16365d] px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-teal-400"
            >
              <option value="" disabled>
                Switch Role...
              </option>
              <option value="DOCTOR">Doctor (Dr. Aarav Mehta)</option>
              <option value="PATIENT">Patient (Rohan Verma)</option>
              <option value="PHARMACY">Pharmacy (Priya Nair)</option>
              <option value="ADMIN">Admin (Dr. Kavita Rao)</option>
            </select>

            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-md border border-slate-600 bg-transparent px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <LogIn className="h-3.5 w-3.5" />
              {user ? user.role : "Login"}
            </Link>

            <button
              type="button"
              onClick={handleResetDemo}
              disabled={switching}
              title="Reset seeded demo scenario"
              className="inline-flex items-center gap-1 rounded-md border border-teal-500/40 bg-teal-600/20 px-2.5 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-600/35"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6">{children}</main>

      {/* Footer with Mandatory Disclaimer */}
      <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-600 no-print">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium text-slate-700">
            <Activity className="h-4 w-4 text-teal-600" />
            <span>RxGuard Demonstration Prototype · P13 Prescription Safety (70%) + P5 Inventory (15%) + P15 Verification (15%)</span>
          </div>
          <p className="text-slate-600 font-medium">
            This prototype is for demonstration purposes and does not replace professional medical advice.
          </p>
        </div>
      </footer>
    </>
  );
}
