import { NextResponse } from "next/server";
import {
  listAllAuditEvents,
  listNotifications,
  listVerificationLogs,
} from "@/lib/store";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const rxCode = searchParams.get("rxCode") || "";
  const stage = searchParams.get("stage") || "";
  const role = searchParams.get("role") || "";
  const notifRole = searchParams.get("notifRole") || "";

  return NextResponse.json({
    events: listAllAuditEvents({ rxCode, stage, role }),
    verificationLogs: listVerificationLogs(),
    notifications: listNotifications(notifRole),
  });
}
