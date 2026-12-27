import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "RxGuard — Intelligent Prescription Safety & Medicine Verification",
  description:
    "Demonstration healthcare safety platform for prescription interaction analysis, pharmacy stock readiness, and medicine batch verification.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
