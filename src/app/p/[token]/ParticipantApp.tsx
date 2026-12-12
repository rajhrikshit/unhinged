"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ParticipantView } from "@/lib/view";
import type { SafetyAssessment, SharePacket } from "@/lib/protocol/schemas";
import { EMERGENCY, RESOURCES, type Resource } from "@/lib/safety/resources";

type Action = "message" | "draft" | "approve" | "retry" | "close";

export function ParticipantApp({ token }: { token: string }) {
  const [view, setView] = useState<ParticipantView | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/p/${token}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) setFatal(data.error ?? "Couldn't load this bridge.");
    else setView(data);
  }, [token]);

  const act = useCallback(
    async (action: Action, body: object = {}) => {
      setBusy(action);
      setError(null);
      try {
        const res = await fetch(`/api/p/${token}/${action}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) setError(data.error ?? "Something went wrong.");
        else if (data.deleted) setFatal("Closed. Everything from this bridge has been deleted.");
        else setView(data);
        return res.ok;
      } finally {
        setBusy(null);
      }
    },
    [token],
  );

  useEffect(() => {
    // Initial fetch of external data; setState happens after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Poll while waiting on the other person or on the agents.
  const waiting =
    view &&
    (view.bridgeStatus === "running" ||
      (view.bridgeStatus === "intake" && (view.me.packetStatus === "approved" || view.inviteToken)));
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [waiting, load]);

  if (fatal) return <Shell><p className="text-muted">{fatal}</p></Shell>;
  if (!view) return <Shell><p className="text-muted">Loading…</p></Shell>;

  return (
    <Shell>
      <Header view={view} />
      {error && <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-sm">{error}</p>}
      <div className="mt-6">
        <Body view={view} act={act} busy={busy} token={token} />
      </div>
    </Shell>
  );
}

function Body({ view, act, busy }: {
  view: ParticipantView;
  act: (a: Action, body?: object) => Promise<boolean>;
  busy: Action | null;
  token: string;
}) {
  const { me, partner, bridgeStatus } = view;

  if (bridgeStatus === "closed") return <Card>This bridge was closed.</Card>;
  if (me.safety?.level === "halt") return <SafetyPanel safety={me.safety} onClose={() => act("close")} busy={busy} />;
  if (bridgeStatus === "complete" && view.outcome) return <Outcome view={view} />;
  if (bridgeStatus === "running")
    return (
      <Card>
        <p className="font-medium">The agents are talking.</p>
        <p className="mt-1 text-sm text-muted">
          They&apos;re reflecting each other&apos;s side, checking they heard it right, and finding common ground.
          This usually takes a minute or two.
        </p>
        <Retry act={act} busy={busy} />
      </Card>
    );
  if (bridgeStatus === "failed")
    return (
      <Card>
        <p>Something went wrong while the agents were talking. Nothing was lost.</p>
        <Retry act={act} busy={busy} always />
      </Card>
    );

  return (
    <div className="space-y-6">
      {view.inviteToken && <Invite token={view.inviteToken} partnerName={partner.name} />}
      {me.packetStatus === "approved" ? (
        <Card>
          <p className="font-medium">You&apos;re all set.</p>
          <p className="mt-1 text-sm text-muted">
            {partner.stage === "ready"
              ? "Both of you are ready. Starting…"
              : `Waiting for ${partner.name} to finish. Leave this page open or come back later with the same link.`}
          </p>
        </Card>
      ) : me.packetStatus === "draft" && me.packet ? (
        <>
          <PacketEditor
            packet={me.packet}
            partnerName={partner.name}
            busy={busy}
            onApprove={(packet) => act("approve", { packet })}
          />
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Not quite right? Keep talking to your agent instead</summary>
            <div className="mt-3">
              <Chat view={view} act={act} busy={busy} />
            </div>
          </details>
        </>
      ) : (
        <Chat view={view} act={act} busy={busy} />
      )}
      <CloseLink act={act} busy={busy} />
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">{children}</main>;
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-border bg-surface p-5">{children}</div>;
}

const STAGE_LABEL = { not_started: "hasn't started", in_progress: "is talking to their agent", ready: "is ready" };

function Header({ view }: { view: ParticipantView }) {
  return (
    <header>
      <Link href="/" className="text-sm font-medium tracking-wide text-accent">unhinged</Link>
      <h1 className="mt-1 text-2xl font-semibold">{view.topic}</h1>
      <p className="mt-1 text-sm text-muted">
        You&apos;re {view.me.name}. {view.partner.name} {STAGE_LABEL[view.partner.stage]}.
      </p>
    </header>
  );
}

function Invite({ token, partnerName }: { token: string; partnerName: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? `${window.location.origin}/p/${token}` : `/p/${token}`;
  return (
    <div className="rounded-xl border border-accent/40 bg-accent-soft p-5">
      <p className="font-medium">Send {partnerName} their link</p>
      <p className="mt-1 text-sm text-muted">
        It&apos;s their private space, and it works in one browser only. Don&apos;t open it yourself.
      </p>
      <div className="mt-3 flex gap-2">
        <input readOnly value={url} className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
        <button
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}
          className="rounded-lg bg-foreground px-3 py-2 text-sm text-background"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function Chat({ view, act, busy }: {
  view: ParticipantView;
  act: (a: Action, body?: object) => Promise<boolean>;
  busy: Action | null;
}) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const turns = view.me.intake;
  const userTurns = turns.filter((t) => t.role === "user").length;

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), [turns.length, pending]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const msg = text.trim();
    if (!msg) return;
    setPending(msg);
    setText("");
    const ok = await act("message", { text: msg });
    if (!ok) setText(msg);
    setPending(null);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <Bubble who="agent">
          Hi {view.me.name}. This is just between us. Tell me what happened with {view.partner.name}, in whatever words
          come. Nothing is shared until you approve it.
        </Bubble>
        {turns.map((t, i) => (
          <Bubble key={i} who={t.role === "user" ? "me" : "agent"}>{t.content}</Bubble>
        ))}
        {pending && <Bubble who="me">{pending}</Bubble>}
        {busy === "message" && <Bubble who="agent"><span className="text-muted">…</span></Bubble>}
        <div ref={endRef} />
      </div>
      <form onSubmit={send} className="flex gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={2}
          maxLength={4000}
          placeholder="Type here…"
          className="min-w-0 flex-1 resize-none rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-accent"
        />
        <button disabled={!!busy || !text.trim()} className="rounded-lg bg-foreground px-4 text-background disabled:opacity-40">
          Send
        </button>
      </form>
      {userTurns >= 2 && (
        <button
          onClick={() => act("draft")}
          disabled={!!busy}
          className="w-full rounded-lg border border-accent px-4 py-2 text-accent disabled:opacity-50"
        >
          {busy === "draft" ? "Drafting…" : "Draft what to share"}
        </button>
      )}
    </div>
  );
}

function Bubble({ who, children }: { who: "me" | "agent"; children: React.ReactNode }) {
  const mine = who === "me";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-[15px] leading-relaxed ${
          mine ? "bg-bubble-me text-bubble-me-fg" : "border border-border bg-surface"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

const PACKET_FIELDS: { key: keyof SharePacket; label: string; list?: boolean }[] = [
  { key: "whatHappened", label: "What happened, from my side" },
  { key: "feelings", label: "What I felt (comma separated)", list: true },
  { key: "needs", label: "What I needed (comma separated)", list: true },
  { key: "request", label: "What I'm asking for" },
  { key: "myPart", label: "My part in it" },
  { key: "anythingElse", label: "Anything else (optional)" },
];

function PacketEditor({ packet, partnerName, busy, onApprove }: {
  packet: SharePacket;
  partnerName: string;
  busy: Action | null;
  onApprove: (p: SharePacket) => void;
}) {
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(
      PACKET_FIELDS.map(({ key, list }) => [key, list ? (packet[key] as string[]).join(", ") : (packet[key] as string)]),
    ) as Record<keyof SharePacket, string>,
  );

  const toPacket = (): SharePacket => ({
    whatHappened: draft.whatHappened,
    feelings: draft.feelings.split(",").map((s) => s.trim()).filter(Boolean),
    needs: draft.needs.split(",").map((s) => s.trim()).filter(Boolean),
    request: draft.request,
    myPart: draft.myPart,
    anythingElse: draft.anythingElse,
  });

  return (
    <Card>
      <p className="font-medium">This is what {partnerName}&apos;s agent will see</p>
      <p className="mt-1 text-sm text-muted">
        Exactly this, nothing more. Edit anything. It should sound like you.
      </p>
      <div className="mt-4 space-y-4">
        {PACKET_FIELDS.map(({ key, label, list }) => (
          <label key={key} className="block text-sm">
            <span className={key === "myPart" ? "font-medium text-accent" : ""}>{label}</span>
            <textarea
              rows={list ? 1 : key === "whatHappened" ? 4 : 2}
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              className="mt-1 w-full resize-y rounded-lg border border-border bg-background px-3 py-2 outline-none focus:border-accent"
            />
          </label>
        ))}
      </div>
      <button
        onClick={() => onApprove(toPacket())}
        disabled={!!busy || !draft.myPart.trim()}
        className="mt-5 w-full rounded-lg bg-foreground px-4 py-2 text-background disabled:opacity-40"
      >
        {busy === "approve" ? "Sending…" : `Approve and share with ${partnerName}'s agent`}
      </button>
    </Card>
  );
}

function Outcome({ view }: { view: ParticipantView }) {
  const o = view.outcome!;
  const d = o.debrief;
  const them = view.partner.name;
  return (
    <div className="space-y-5">
      <Card>
        <p className="text-xs uppercase tracking-wide text-muted">Your debrief: only you can see this</p>
        <Section title={`${them}'s side`}>{d.theirSide}</Section>
        <Section title="What you may have missed">{d.whatYouMayHaveMissed}</Section>
        <Section title="Your part" accent>{d.yourPart}</Section>
        <Section title={`What ${them} owns`}>{d.whatTheyOwn}</Section>
        <Section title="One thing to try">{d.oneThingToTry}</Section>
      </Card>

      <div className="rounded-xl border border-accent/40 bg-accent-soft p-5">
        <p className="font-medium">When you&apos;re ready, talk to {them}</p>
        <p className="mt-2 text-[15px] italic">&ldquo;{d.conversationOpener}&rdquo;</p>
      </div>

      <Card>
        <p className="font-medium">Where you meet</p>
        <List title="Shared ground" items={o.reconciliation.sharedGround} />
        <List title="Possible misreadings" items={o.reconciliation.misreadings} />
        <List title="Real tensions" items={o.reconciliation.tensions} />
        <List title="Things to try together" items={o.reconciliation.proposals} />
      </Card>

      <details className="rounded-xl border border-border bg-surface p-5 text-sm">
        <summary className="cursor-pointer font-medium">What {them} shared, and how their agent heard you</summary>
        <Section title={`${them} in their own words`}>
          {o.partnerPacket.whatHappened}
          {"\n\n"}Felt: {o.partnerPacket.feelings.join(", ")}. Needed: {o.partnerPacket.needs.join(", ")}.
          {"\n"}Asking for: {o.partnerPacket.request}
          {"\n"}Their part: {o.partnerPacket.myPart}
          {o.partnerPacket.anythingElse ? `\n${o.partnerPacket.anythingElse}` : ""}
        </Section>
        <Section title={`How ${them}'s agent heard you`}>{o.howTheyHeardMe.heard}</Section>
      </details>
    </div>
  );
}

function Section({ title, children, accent }: { title: string; children: React.ReactNode; accent?: boolean }) {
  return (
    <div className="mt-4">
      <p className={`text-sm font-medium ${accent ? "text-accent" : ""}`}>{title}</p>
      <p className="mt-1 whitespace-pre-wrap leading-relaxed">{children}</p>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <p className="text-sm font-medium">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {items.map((it, i) => <li key={i}>{it}</li>)}
      </ul>
    </div>
  );
}

function Retry({ act, busy, always }: { act: (a: Action) => Promise<boolean>; busy: Action | null; always?: boolean }) {
  // While running, the server only honours retry if the run has gone stale.
  const [show, setShow] = useState(!!always);
  useEffect(() => {
    if (always) return;
    const id = setTimeout(() => setShow(true), 5 * 60 * 1000);
    return () => clearTimeout(id);
  }, [always]);
  if (!show) return null;
  return (
    <button onClick={() => act("retry")} disabled={!!busy} className="mt-3 rounded-lg border border-border px-3 py-1.5 text-sm">
      {busy === "retry" ? "Retrying…" : "Try again"}
    </button>
  );
}

function CloseLink({ act, busy }: { act: (a: Action) => Promise<boolean>; busy: Action | null }) {
  return (
    <button
      onClick={() => confirm("Close and delete this bridge for both of you? Your chats, shares and debriefs are deleted for good.") && act("close")}
      disabled={!!busy}
      className="text-xs text-muted underline"
    >
      Close this bridge
    </button>
  );
}

function SafetyPanel({ safety, onClose, busy }: {
  safety: SafetyAssessment;
  onClose: () => void;
  busy: Action | null;
}) {
  const selfHarm = safety.kind === "self_harm";
  return (
    <Card>
      <p className="font-medium">Let&apos;s pause here</p>
      <p className="mt-2 leading-relaxed">
        {selfHarm
          ? "Some of what you shared sounds really heavy, and you deserve support from a person right now, not an app."
          : "Some of what you shared suggests this might be about safety, not just a disagreement. Mediation isn't the right tool for that, and we don't want to put you at risk."}{" "}
        Nothing has been sent to the other person. They only see that you haven&apos;t finished yet.
      </p>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
        <li>{EMERGENCY}</li>
        {(selfHarm ? [RESOURCES.selfHarm, RESOURCES.anywhere] : [RESOURCES.abuse, RESOURCES.anywhere]).map((r: Resource) => (
          <li key={r.label}>
            {r.label}:{" "}
            {r.url ? (
              <a className="underline" href={r.url} target="_blank" rel="noreferrer">{r.how}</a>
            ) : (
              <b>{r.how}</b>
            )}
            .
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        You can close this bridge quietly. Everything is deleted, and the other person will only see that their link no longer works, which looks the same as any other closure.
      </p>
      <button onClick={onClose} disabled={!!busy} className="mt-3 rounded-lg border border-border px-3 py-1.5 text-sm">
        Close quietly
      </button>
    </Card>
  );
}
