import { NextResponse } from "next/server";
import { errorResponse, setClaimCookie } from "@/lib/http";
import { createBridge, HttpError } from "@/lib/service";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    // While testing, starting a bridge (which spends API credits) needs the invite code.
    // Participant links work without it: they are already capabilities.
    const code = process.env.UNHINGED_ACCESS_CODE;
    if (code && body.accessCode !== code) {
      throw new HttpError(403, "unhinged is invite-only for now. Use the link you were sent.");
    }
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
