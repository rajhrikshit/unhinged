import { NextResponse, type NextRequest } from "next/server";
import { purgeExpired } from "@/lib/service";

/**
 * Daily retention job (vercel.json). Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 * Refuses to run if CRON_SECRET isn't set, so the endpoint is never open.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const deleted = await purgeExpired();
  console.log(`[purge] deleted ${deleted} expired bridge(s)`);
  return NextResponse.json({ deleted });
}
