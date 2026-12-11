import { Suspense } from "react";
import { ParticipantApp } from "./ParticipantApp";

// The token is request data, so it's read inside Suspense and the page shell can still prerender.
export default function ParticipantPage({ params }: PageProps<"/p/[token]">) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-2xl px-4 py-12 text-muted">Loading…</main>}>
      <WithToken params={params} />
    </Suspense>
  );
}

async function WithToken({ params }: { params: PageProps<"/p/[token]">["params"] }) {
  const { token } = await params;
  return <ParticipantApp token={token} />;
}
