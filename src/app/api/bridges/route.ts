import { NextResponse } from "next/server";
import { errorResponse, setClaimCookie } from "@/lib/http";
import { createBridge } from "@/lib/service";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const created = await createBridge({
      topic: String(body.topic ?? ""),
      myName: String(body.myName ?? ""),
      partnerName: String(body.partnerName ?? ""),
    });
    const res = NextResponse.json({ token: created.token });
    setClaimCookie(res, created.participantId, created.claimSecret);
    return res;
  } catch (err) {
    return errorResponse(err);
  }
}
