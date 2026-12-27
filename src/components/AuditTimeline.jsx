import { CheckCircle2, Circle, Clock, ShieldAlert } from "lucide-react";

const LIFECYCLE_STAGES = [
  "Created",
  "Analysed",
  "Reviewed",
  "Approved",
  "Viewed by pharmacy",
  "Dispensed",
];

export default function AuditTimeline({ auditEvents = [] }) {
  const completedByStage = new Map();
  for (const ev of auditEvents) {
    if (!completedByStage.has(ev.stage)) {
      completedByStage.set(ev.stage, ev);
    }
  }

  return (
    <div className="space-y-5">
      {/* 6-Stage Lifecycle Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {LIFECYCLE_STAGES.map((stage, idx) => {
          const ev = completedByStage.get(stage);
          const done = Boolean(ev);
          return (
            <div
              key={stage}
              className={`rounded-lg border p-3 transition-colors ${
                done
                  ? "border-teal-300 bg-teal-50/70"
                  : "border-slate-200 bg-slate-50 text-slate-500"
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Step {idx + 1}
                </span>
                {done ? (
                  <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                )}
              </div>
              <div
                className={`text-xs font-bold ${
                  done ? "text-[#0F2744]" : "text-slate-500"
                }`}
              >
                {stage}
              </div>
              <div className="mt-1 text-[11px] text-slate-600 truncate">
                {ev ? new Date(ev.createdAt).toLocaleString() : "Pending"}
              </div>
            </div>
          );
        })}
      </div>

      {/* Chronological Event Feed */}
      <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {auditEvents.length === 0 ? (
          <div className="p-4 text-sm text-slate-500 flex items-center gap-2">
            <Clock className="h-4 w-4" />
            No audit events recorded yet.
          </div>
        ) : (
          auditEvents.map((ev) => {
            const isBlocked = ev.stage.toLowerCase().includes("blocked");
            return (
              <div key={ev.id} className="p-3.5 flex items-start gap-3">
                <div className="mt-0.5 shrink-0">
                  {isBlocked ? (
                    <ShieldAlert className="h-4 w-4 text-red-600" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded ${
                          isBlocked
                            ? "bg-red-100 text-red-800"
                            : "bg-slate-100 text-[#0F2744]"
                        }`}
                      >
                        {ev.stage}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {ev.actorName} ({ev.actorRole})
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {ev.summary}
                  </p>
                  {ev.details ? (
                    <p className="mt-0.5 text-xs text-slate-600">{ev.details}</p>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
