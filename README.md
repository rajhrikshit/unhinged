# unhinged

Two personal AI agents, one per person, help two people understand each other after a conflict.
Each person talks privately to their own agent and approves exactly what gets shared. The agents
reflect each other's side, a neutral mediator finds common ground, and each person gets a private
debrief: their side, your part, one thing to try, and a way to open the real conversation.

Vision, prior art and roadmap: [`docs/VISION.md`](docs/VISION.md). Contributor rules: [`CLAUDE.md`](CLAUDE.md).

## Run it

```bash
npm install
cp .env.example .env.local
ant auth login                 # once: signs the SDK in to Claude, no API key needed
npm run dev                    # creates the local SQLite DB, then serves on :3000
```

### Claude credentials

The agents run on unhinged's own Claude account, never on either person's assistant: that keeps
the bridge neutral and lets us enforce the privacy firewall and safety screen. The client is
`new Anthropic()` with no arguments, so it picks up whichever credential is present:

| Where | Credential |
|---|---|
| Your laptop | `ant auth login` profile ([install `ant`](https://github.com/anthropics/anthropic-cli/releases)) |
| Deploys, CI | Workload Identity Federation: the host's OIDC token, exchanged for a short-lived token. Variables are in `.env.example`. |
| Fallback | `ANTHROPIC_API_KEY` with a Console spend limit. It overrides the profile when set. |

`ant auth status` shows which credential is active. Usage is billed to the Console organization.

Set `UNHINGED_FAKE_LLM=1` to click through the whole flow with canned responses and no API cost.
To try it as two people locally, open the invite link in a different browser or a private window.
Each link locks to the first browser that opens it.

## Deploy (Vercel + Turso)

1. Import the repo into Vercel. Next.js is detected automatically.
2. Add the **Turso** integration from the Vercel Marketplace. It sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
3. Set `ANTHROPIC_API_KEY` (a separate key with a spend limit) and `UNHINGED_ACCESS_CODE` in the project's environment variables.
4. Production deploys apply the schema before building (`vercel-build` runs `drizzle-kit push`
   when `VERCEL_ENV=production`). Additive changes apply; destructive ones fail the deploy rather
   than lose data. To push by hand: `npx vercel env pull .env.production.local`, then `npm run db:push:prod`.
5. Testers start a bridge from `https://<your-app>/?code=<UNHINGED_ACCESS_CODE>`.

## How a bridge works (Phase 0)

1. **Intake**: each person has a private chat with their own agent.
2. **Share packet**: the agent drafts what to share, and the person edits and approves it.
   A private safety screen runs here, and pauses the bridge if fear, violence, coercion or self-harm comes up.
3. **Reflect**: each agent reflects the other person's packet ("what I'm hearing is…").
4. **Check**: each owner's agent checks that reflection against the packet that was approved.
5. **Mediate**: a neutral mediator finds shared ground, misreadings, real tensions and proposals.
6. **Debrief**: each agent writes a private debrief for its own person.

**Privacy firewall:** steps 3-5 see only approved packets. A person's raw intake is read only by
their own agent (steps 1, 2 and 6). This is enforced in `src/lib/protocol/bridge.ts` and tested in
`bridge.test.ts`. What each person can see is decided in one place, `src/lib/view.ts`.

## Layout

```
src/lib/protocol/   schemas, prompts, LLM client, bridge orchestration (no I/O)
src/lib/service.ts  DB-backed operations (create, intake, draft, approve, run, close)
src/lib/view.ts     the privacy filter for what a participant sees
src/app/            landing page, participant page, API routes
```

## Commands

`npm run check` runs typecheck, lint and tests, and must pass before any commit.
`npm run db:push` syncs the schema.
