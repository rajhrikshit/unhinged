import { NextResponse, type NextRequest } from "next/server";
import { claimCookieName, HttpError, loadByToken, type Loaded } from "./service";
import { buildView } from "./view";

const COOKIE_MAX_AGE = 60 * 60 * 24 * 90;

export function setClaimCookie(res: NextResponse, participantId: string, secret: string) {
  res.cookies.set(claimCookieName(participantId), secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(err);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/**
 * Load the participant for `token`, run `fn`, then respond with their fresh, privacy-filtered view.
 * Sets the claim cookie if this request was the first to open the link.
 */
export async function withParticipant(
  req: NextRequest,
  token: string,
  fn?: (loaded: Loaded) => Promise<void>,
  { deletes = false } = {},
): Promise<NextResponse> {
  try {
    const cookie = (id: string) => req.cookies.get(claimCookieName(id))?.value;
    const loaded = await loadByToken(token, cookie);
    if (fn) await fn(loaded);
    // Nothing left to show once fn deleted the bridge.
    if (deletes) return NextResponse.json({ deleted: true });
    // Re-read so the view reflects whatever fn changed. The cookie is guaranteed valid now.
    const fresh = await loadByToken(token, () => loaded.me.claimSecret ?? undefined);
    const res = NextResponse.json(buildView(fresh.bridge, fresh.me, fresh.partner));
    if (loaded.newClaim) setClaimCookie(res, loaded.me.id, loaded.newClaim);
    return res;
  } catch (err) {
    return errorResponse(err);
  }
}
