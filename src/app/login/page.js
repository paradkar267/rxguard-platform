"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck, Stethoscope, UserCheck, ClipboardCheck, SlidersHorizontal } from "lucide-react";
import { MEDICAL_DISCLAIMER } from "@/lib/seed-data";

const ROLE_META = {
  DOCTOR: {
    icon: Stethoscope,
    accent: "border-[#0F2744] bg-slate-50",
    badge: "bg-[#0F2744] text-white",
    highlights: [
      "Create patient profiles & allergies",
      "Upload Rx image/PDF or enter manually",
      "Review Red/Amber interaction & duplicate alerts",
      "Approve safety-validated QR prescriptions",
    ],
  },
  PATIENT: {
    icon: UserCheck,
    accent: "border-teal-600 bg-teal-50/40",
    badge: "bg-teal-700 text-white",
    highlights: [
      "View approved QR digital prescriptions",
      "Read dosage & timing instructions",
      "Search nearby pharmacy stock availability",
      "Track live dispensing status",
    ],
  },
  PHARMACY: {
    icon: ClipboardCheck,
    accent: "border-indigo-600 bg-indigo-50/40",
    badge: "bg-indigo-800 text-white",
    highlights: [
      "Inspect approved prescriptions",
      "Check real-time stock & reserve medicines",
      "Verify batch authenticity & expiry date",
      "Block expired/mismatched batches before dispensing",
    ],
  },
  ADMIN: {
    icon: SlidersHorizontal,
    accent: "border-amber-600 bg-amber-50/40",
    badge: "bg-amber-700 text-white",
    highlights: [
      "Manage demo interaction rules & source notes",
      "Add formulary medicine records",
      "Register & manage pharmacies",
      "Audit full prescription lifecycle logs",
    ],
  },
};

export default function LoginPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState([]);
  const [email, setEmail] = useState("doctor@rxguard.demo");
  const [password, setPassword] = useState("RxDemo123!");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/auth")
      .then((r) => r.json())
      .then((data) => setAccounts(data.demoAccounts || []))
      .catch(() => {});
  }, []);

  const routeForRole = (role) => {
    if (role === "DOCTOR") return "/doctor";
    if (role === "PATIENT") return "/patient";
    if (role === "PHARMACY") return "/pharmacy";
    return "/admin/rules";
  };

  const handleCredentialLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed.");
        return;
      }
      router.push(routeForRole(data.user.role));
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSelect = async (acc) => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: acc.role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not switch role.");
        return;
      }
      router.push(routeForRole(data.user.role));
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2744]">Sign In or Select Demo Role</h1>
          <p className="text-sm text-slate-600">
            Choose any demonstration persona for instant access, or sign in with the seeded credentials below.
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Demo Role Cards */}
        <div className="lg:col-span-8 grid sm:grid-cols-2 gap-4">
          {accounts.map((acc) => {
            const meta = ROLE_META[acc.role] || ROLE_META.DOCTOR;
            const Icon = meta.icon;
            return (
              <div
                key={acc.id}
                className={`rounded-xl border-2 p-5 flex flex-col justify-between bg-white ${meta.accent}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${meta.badge}`}>
                      {acc.role}
                    </span>
                    <Icon className="h-5 w-5 text-[#0F2744]" />
                  </div>
                  <h2 className="mt-3 text-base font-bold text-[#0F2744]">{acc.name}</h2>
                  <p className="text-xs text-slate-600">{acc.subtitle}</p>
                  <p className="mt-1 text-xs font-mono text-slate-700">
                    {acc.email} · Pass: RxDemo123!
                  </p>
                  <ul className="mt-3 space-y-1 text-xs text-slate-700">
                    {meta.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-1.5">
                        <span className="text-teal-600 font-bold">•</span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoSelect(acc)}
                  className="mt-4 w-full rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16365d] disabled:opacity-60"
                >
                  Enter as {acc.role}
                </button>
              </div>
            );
          })}
        </div>

        {/* Manual Credential Login Form */}
        <div className="lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2 text-[#0F2744]">
              <Lock className="h-5 w-5" />
              <h2 className="text-lg font-bold">Credential Login</h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              All demo accounts use password <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">RxDemo123!</code>
            </p>

            {error ? (
              <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {error}
              </div>
            ) : null}

            <form onSubmit={handleCredentialLogin} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Demo Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2744] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F2744] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700 shrink-0 mt-0.5" />
              <span>{MEDICAL_DISCLAIMER}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
