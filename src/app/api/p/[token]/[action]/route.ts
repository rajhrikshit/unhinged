import { after, type NextRequest } from "next/server";
import { withParticipant } from "@/lib/http";
import {
  approve,
  closeBridge,
  draft,
  executeRun,
  HttpError,
  sendIntakeMessage,
  tryStartRun,
} from "@/lib/service";
import { errorResponse } from "@/lib/http";

// A bridge run is several sequential model calls.
export const maxDuration = 300;

export async function POST(req: NextRequest, ctx: RouteContext<"/api/p/[token]/[action]">) {
  const { token, action } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  // `after` is best-effort: if the server dies mid-run, the bridge goes stale and "retry" restarts it.
  const startRun = (bridgeId: string) => after(() => executeRun(bridgeId));

  switch (action) {
    case "message":
      return withParticipant(req, token, async (l) => {
        await sendIntakeMessage(l, String(body.text ?? ""));
      });
    case "draft":
      return withParticipant(req, token, async (l) => {
        await draft(l);
      });
    case "approve":
      return withParticipant(req, token, async (l) => {
        if (await approve(l, body.packet)) startRun(l.bridge.id);
      });
    case "retry":
      return withParticipant(req, token, async (l) => {
        if (await tryStartRun(l.bridge.id, { allowRetry: true })) startRun(l.bridge.id);
      });
    case "close":
      return withParticipant(req, token, closeBridge, { deletes: true });
    default:
      return errorResponse(new HttpError(404, "Unknown action."));
  }
}
