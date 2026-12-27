import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  PackageSearch,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  SlidersHorizontal,
} from "lucide-react";
import { MEDICAL_DISCLAIMER } from "@/lib/seed-data";

const WORKFLOW_STEPS = [
  "1. Doctor creates or uploads Rx",
  "2. System extracts & normalizes medicines",
  "3. Safety engine checks interactions & errors",
  "4. Doctor reviews & acknowledges alerts",
  "5. Doctor approves safety-validated Rx",
  "6. System generates QR digital prescription",
  "7. Patient / pharmacy checks stock availability",
  "8. Pharmacist verifies batch, authenticity & expiry",
  "9. Medicine dispensed only after full validation",
];

export default function LandingPage() {
  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="rounded-2xl bg-[#0F2744] text-white p-6 sm:p-10 shadow-sm border border-slate-800">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1 text-xs font-semibold text-teal-200">
              <ShieldCheck className="h-4 w-4 text-teal-300" />
              Demonstration Prototype · Clinical Safety Workflow
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
              RxGuard: Intelligent Prescription Safety &amp; Medicine Verification Platform
            </h1>

            <p className="text-slate-200 text-base leading-relaxed max-w-2xl">
              One connected healthcare safety workflow from prescription creation to safe dispensing. Detect drug-drug interactions, duplicate active ingredients, allergy conflicts, and dosage errors before issuing a{" "}
              <strong className="text-white">safety-validated prescription</strong>, then verify pharmacy stock and batch authenticity before dispensing.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 transition-colors"
              >
                Launch Demo Role Selector
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/prescriptions/new?sample=sample-polypharmacy"
                className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
              >
                Start Guided Doctor Demo
              </Link>
              <Link
                href="/prescriptions/rx-1001/digital"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10 transition-colors"
              >
                <QrCode className="h-4 w-4" />
                View Sample Digital Rx
              </Link>
            </div>
          </div>

          {/* Core Priority Breakdown (70 / 15 / 15) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-xl bg-[#16365d] border border-slate-600/60 p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-teal-300">
                <span>Core Focus · P13</span>
                <span>~70% Priority</span>
              </div>
              <h2 className="mt-1 text-base font-bold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-300" />
                Prescription Safety &amp; Digital Rx
              </h2>
              <p className="mt-1 text-xs text-slate-200 leading-relaxed">
                OCR &amp; manual entry, drug normalization, interaction rules, duplicate ingredients, allergy &amp; dosage validation, explainable alerts, and QR digital prescriptions.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#16365d] border border-slate-600/60 p-4">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <span>Supporting · P5</span>
                  <span>~15%</span>
                </div>
                <h3 className="mt-1 text-sm font-bold text-white flex items-center gap-1.5">
                  <PackageSearch className="h-4 w-4 text-teal-300" />
                  Smart Inventory
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  Real-time stock search across pharmacies and reservation against approved Rx.
                </p>
              </div>

              <div className="rounded-xl bg-[#16365d] border border-slate-600/60 p-4">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <span>Supporting · P15</span>
                  <span>~15%</span>
                </div>
                <h3 className="mt-1 text-sm font-bold text-white flex items-center gap-1.5">
                  <QrCode className="h-4 w-4 text-teal-300" />
                  Batch Verification
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  QR &amp; manual batch verification blocking expired, mismatched, or unknown batches.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9-Step End-to-End Safety Workflow */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F2744]">
              End-to-End Prescription Safety &amp; Dispensing Workflow
            </h2>
            <p className="text-xs text-slate-600">
              Every decision includes explainable rules and requires explicit doctor or pharmacist sign-off.
            </p>
          </div>
          <Link
            href="/admin/audit"
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
          >
            Inspect Live Audit Trail <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step}
              className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800"
            >
              <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" />
              <span>{step}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Role Portals */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/doctor"
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-[#0F2744] transition-colors"
        >
          <div className="flex items-center justify-between">
            <Stethoscope className="h-6 w-6 text-[#0F2744]" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#0F2744]" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#0F2744]">Doctor Portal</h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Manage patient profiles, create/upload prescriptions, inspect Red/Amber/Green safety alerts, and issue QR prescriptions.
          </p>
        </Link>

        <Link
          href="/patient"
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-700 transition-colors"
        >
          <div className="flex items-center justify-between">
            <UserCheck className="h-6 w-6 text-teal-700" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-teal-700" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#0F2744]">Patient Portal</h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            View safety-validated digital prescriptions, clear dosage instructions, nearby pharmacy stock, and dispensing status.
          </p>
        </Link>

        <Link
          href="/pharmacy"
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-[#0F2744] transition-colors"
        >
          <div className="flex items-center justify-between">
            <ClipboardCheck className="h-6 w-6 text-[#0F2744]" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#0F2744]" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#0F2744]">Pharmacy &amp; Verification</h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Check inventory availability, reserve approved prescriptions, verify batch authenticity &amp; expiry, and dispense safely.
          </p>
        </Link>

        <Link
          href="/admin/rules"
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-[#0F2744] transition-colors"
        >
          <div className="flex items-center justify-between">
            <SlidersHorizontal className="h-6 w-6 text-amber-700" />
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#0F2744]" />
          </div>
          <h3 className="mt-3 text-base font-bold text-[#0F2744]">Admin &amp; Audit</h3>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Maintain demo drug formulary, interaction rules with source notes, registered pharmacies, and full audit logs.
          </p>
        </Link>
      </section>

      {/* Safety Notice */}
      <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
        <FileSearch className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-950 space-y-1">
          <p className="font-bold">Medical Safety &amp; Demonstration Notice</p>
          <p>
            RxGuard does not autonomously prescribe medicines or recommend medicine substitutions without doctor approval. All interaction checks run against a clearly labelled demonstration dataset.{" "}
            <strong>{MEDICAL_DISCLAIMER}</strong>
          </p>
        </div>
      </section>
    </div>
  );
}
