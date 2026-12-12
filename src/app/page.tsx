"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const STEPS = [
  ["Talk to your agent", "Privately tell it what happened and how it felt. Nobody else sees this conversation."],
  ["Approve what's shared", "Your agent drafts what to pass on. You edit it. Nothing crosses without your OK."],
  ["The agents talk", "Each one reflects the other side back, and a neutral mediator looks for common ground."],
  ["Get your debrief", "Their side in words you can hear, your part in it, and a way to start the real conversation."],
];

export default function Home() {
  const router = useRouter();
  const [form, setForm] = useState({ myName: "", partnerName: "", topic: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/bridges", {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Invite-only while testing: the link testers get carries ?code=…
      body: JSON.stringify({ ...form, accessCode: new URLSearchParams(window.location.search).get("code") ?? "" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Couldn't start. Try again.");
      setBusy(false);
      return;
    }
    router.push(`/p/${data.token}`);
  }

  const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-accent";

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:py-20">
      <p className="text-sm font-medium tracking-wide text-accent">unhinged</p>
      <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">
        Let your AIs talk it through, so the two of you can actually hear each other.
      </h1>
      <p className="mt-4 text-muted">
        You each talk to your own agent. The agents compare notes, and you each come back with their side,
        your part, and one thing to try. It doesn&apos;t decide who&apos;s right, ever.
      </p>

      <ol className="mt-10 grid gap-4 sm:grid-cols-2">
        {STEPS.map(([title, body], i) => (
          <li key={title} className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">Step {i + 1}</p>
            <p className="mt-1 font-medium">{title}</p>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </li>
        ))}
      </ol>

      <form onSubmit={start} className="mt-10 space-y-4 rounded-xl border border-border bg-surface p-5">
        <h2 className="font-medium">Start a bridge</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Your name
            <input className={`${field} mt-1`} required maxLength={60} value={form.myName}
              onChange={(e) => setForm({ ...form, myName: e.target.value })} />
          </label>
          <label className="block text-sm">
            Their name
            <input className={`${field} mt-1`} required maxLength={60} value={form.partnerName}
              onChange={(e) => setForm({ ...form, partnerName: e.target.value })} />
          </label>
        </div>
        <label className="block text-sm">
          What&apos;s it about? <span className="text-muted">(they&apos;ll see this)</span>
          <input className={`${field} mt-1`} required maxLength={200} placeholder="e.g. plans changing last minute"
            value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} />
        </label>
        {error && <p className="text-sm text-accent">{error}</p>}
        <button disabled={busy}
          className="rounded-lg bg-foreground px-4 py-2 text-background disabled:opacity-50">
          {busy ? "Starting…" : "Start"}
        </button>
        <p className="text-xs text-muted">
          Not for situations involving fear, violence or control. If you&apos;re in danger, contact local emergency services.
        </p>
      </form>

      <p className="mt-6 text-xs leading-relaxed text-muted">
        What we keep: your private chat, what you choose to share, and the results, for 30 days. Then
        it&apos;s deleted, or straight away if either of you closes the bridge. Messages are processed by
        Anthropic&apos;s Claude, which doesn&apos;t train on them. No accounts, emails or tracking.
      </p>
    </main>
  );
}
