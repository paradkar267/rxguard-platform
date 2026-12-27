import { NextResponse } from "next/server";
import { listPharmacies, searchInventory } from "@/lib/store";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") || "";
  const pharmacyId = searchParams.get("pharmacyId") || "";
  const status = searchParams.get("status") || "";
  return NextResponse.json({
    inventory: searchInventory({ query, pharmacyId, status }),
    pharmacies: listPharmacies(),
  });
}
