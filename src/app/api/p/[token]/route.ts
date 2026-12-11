import type { NextRequest } from "next/server";
import { withParticipant } from "@/lib/http";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/p/[token]">) {
  const { token } = await ctx.params;
  return withParticipant(req, token);
}
