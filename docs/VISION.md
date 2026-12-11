# unhinged — vision, pieces, and prior art

_Draft, 2026-12-11_

## The idea in one paragraph

Everyone already tells an AI what they think, what worries them, what makes them happy, where their
boundaries are and what hurts them. That AI is patient in a way people often aren't with the ones
they love. So give each person their own AI that knows them, let the two AIs talk to each other about
a conflict, and have each AI come back to its human with an account they can take in: what the other
person is feeling, what they missed, where they were wrong, and one thing to try. The goal is not to
replace the human conversation. It's to make that conversation possible.

## Why two AIs and not one mediator

This is the core architectural insight, not a gimmick. A single AI mediator that holds both people's
private context will leak one person's confessions into its read of the other. Two agents, each holding
only its own human's context and exchanging **only what that human has approved**, is an
information-flow boundary. Privacy is enforced by the structure, not by a promise in a system prompt.

## The pieces

### 1. Self-model (per person, private)
What your AI knows about you, built from ongoing conversations:
- needs, values, triggers, boundaries, what makes you feel cared for
- communication style (withdraws vs. pursues, how you ask for things, what you say when you mean something else)
- relationship history and recurring patterns
- **your known blind spots**, so the agent can name your part later

It is inspectable and editable by you, and every item has a sharing tier:
`private` (never leaves) · `ask` (agent may propose sharing it, you approve) · `shareable`.

### 2. Personal agent (your interpreter, not your lawyer)
Speaks for you using the self-model. It advocates for your **feelings and needs**, never for a
**verdict** ("I'm right"). This is the most important design rule. See risks below.

### 3. Bridge session (the protocol between two agents)
Structured rounds borrowed from Nonviolent Communication, Gottman and Imago "mirroring":

1. **Intake (private).** Each person tells their agent about the issue. The agent asks clarifying
   questions and drafts a *share packet*: what happened from my view, what I felt, the underlying need,
   what I'm asking for, and what I think my own part was. **The human approves or edits it before it is sent.**
2. **Exchange.** Agent A presents A's packet. Agent B reflects back what it understood ("what I heard is…").
   A confirms or corrects it. Then they swap.
3. **Reconcile.** A neutral moderator call sees only the two approved packets plus the exchange.
   It finds shared ground, misreadings, needs that really conflict, and candidate proposals (the
   Habermas Machine pattern: draft, critique, revise).
4. **Debrief (private).** Each agent translates the result back into its own human's language:
   - what they are feeling and needing, put the way you'll hear it
   - what you likely missed
   - **your part** (required, and the debriefs must be symmetric)
   - one concrete thing to try, and an opener for the real conversation
5. **Optional joint note.** A short shared summary that both people approve.

### 4. Consent and disclosure layer
- Both people must opt in to a bridge. No agent ever contacts a non-user. This is the opposite of the
  MoltMatch failure mode and the reason Match Group bans third-party agents.
- Nothing crosses the bridge without per-session approval.
- Either person can end a session or delete a bridge's history at any time.

### 5. Safety layer
- **Abuse and coercion screening.** If either side's intake shows fear, control, threats or violence, the
  system does **not** mediate. It privately offers resources to that person. Mediation between unequal
  parties can hurt the weaker one, and an abuser could wield "even your AI says you're wrong."
- Crisis detection and handoff, plus clear messaging that this is not therapy.
- Signals that suggest a human professional should get involved.

### 6. Solo mode (the on-ramp)
The product only fully works when both people are in it, so solo mode has to be useful on its own:
"help me understand what's going on and what they might be feeling." It ends with an invitation:
"want their side? Send them a link." **The invite is the growth loop.**

## Risks, honestly

| Risk | Why it matters | Mitigation |
|---|---|---|
| **Sycophancy** | Research (Stanford/Cheng et al., *Science* 2026) finds models affirm users' actions ~50% more than humans do. People who get affirmed become *less* willing to repair the relationship, and they still prefer the flattering bot. An "advocate" agent makes this worse. | Advocate for feelings, never verdicts. Make "your part" mandatory and symmetric in debriefs. Build an eval suite of scripted conflicts that scores each debrief for one-sidedness. |
| **Weaponization / abuse** | A controlling partner uses the AI's output as an authority. | Screening and refusal to mediate (above). Never output "who's right." |
| **Privacy** | Intimate data, and a second party's data at that. | Two-agent boundary, sharing tiers, per-session approval, encryption, deletion. |
| **Humans skip the talk** | Outsourcing the relationship itself. | Every session ends by pointing back to a human conversation, never a "resolved by AI" verdict. |
| **Two-sided adoption** | Needs both people. | Solo mode has standalone value, and the invite link drives growth. |
| **Not therapy** | Regulatory and ethical lines. | Clear positioning, escalation to professionals, no diagnosis. |

## Prior art (as of Dec 2026)

**Agent-to-agent dating (matching, not repair)**
- Whitney Wolfe Herd (Bumble) floated "your AI concierge dates other people's concierges" in May 2024.
  Bumble's actual 2026 product, **Bee**, is a personal matchmaker that does *not* talk to other people's agents.
- **MoltMatch** (early 2026, OpenClaw agents) let agents flirt, swipe and message on users' behalf.
  It drew a backlash: users didn't know their agents had signed them up, and a model's photos were used without consent.
- **Match Group** (Tinder, Hinge, OkCupid) now bars third-party AI agents from running profiles or messaging users.

**AI matchmakers**: Tinder **Chemistry** (US/Canada since Mar 2026), **Known** (voice-interview matchmaker,
$9.7M), **Ditto** (college students, simulates dates, $9.2M), **Sitch** (poor recent reviews).
These all compete on *finding* someone. None of them help two people *understand each other* once they've found each other.

**AI couples mediators (the closest neighbours)**
- **FeelPair**: shared chat with an AI mediator plus a private 1:1 before inviting the partner.
- **CoupleRef**: live three-way "AI referee."
- **Auralink**: structured shuttle mediation, $10/mo.
- **Argument**: structured disputes for couples, roommates and coworkers.
- **Ashti**: solo-founder project with private partner spaces.
- Broader coaching apps: Maia, Flamme, Ember, Lasting, Paired.

All of these are **one AI hearing both sides** (shared or shuttle). None of them gives each person a
**persistent personal AI with long-term self-knowledge** that represents them in a bounded exchange.

**Research**
- PLOS Mental Health (Feb 2025, 830 participants): ChatGPT's responses to couples-therapy vignettes
  were rated higher than therapists' on common therapeutic factors, and people could barely tell
  which was which. These were hypothetical vignettes, not treatment.
- University of Lausanne (Vowels): couples liked an AI acting as a neutral text moderator.
- DeepMind **Habermas Machine** (*Science*, 2024, more than 5,000 participants): AI-drafted group
  statements were preferred over human mediators' 56% of the time and reduced disagreement.
- Sycophancy research (above) is the strongest warning for this product.

## Where unhinged is different

1. **Persistent self-model**: your agent knows you across months, not just this argument.
2. **Two bounded agents**: privacy by structure.
3. **Repair, not matching**: we don't compete with dating apps or break their rules.
4. **Anti-sycophancy as the product**: "where you're wrong" is a feature people come for.

## Build plan (proposed)

**Phase 0: prove the loop (no persistent memory yet)**
Web app. Person A starts a bridge about one specific issue and invites B with a link. Each does a
private intake and approves a share packet. The agents exchange, the moderator reconciles, and each
person gets a debrief. Test it with real couples and friends.
Success metric: both people say "I understand them better" *and* "I see my part."

**Phase 1: self-model**
Ongoing private chat with your agent. Extract a structured, editable self-model with sharing tiers,
and have intake draw on it.

**Phase 2: safety and evals hardening**
Abuse screening, a sycophancy and symmetry eval suite, and crisis flows. (A basic version of the
screening has to ship in Phase 0.)

**Phase 2.5: mediator agent** _(idea parked 2026-12-11)_
Phase 0 already has a neutral mediator, but only as a single reconcile step. The fuller version
is a third agent sitting *between* the two personal agents:
- It runs the exchange actively. It can ask either agent clarifying questions, and those
  questions route back to the human if the agent can't answer from the approved packet.
- It uses a Habermas-style loop: draft common-ground statements, have each side critique them, then revise.
- It sees only cross-bridge content, never either person's private context. Its neutrality is
  structural, not just a matter of prompting.
- It decides when the exchange has converged, or when it should hand off to a human conversation
  or a professional.

**Phase 3: beyond couples**
Friends, family and housemates. The protocol is the same; the framing differs.

## Open design track: bringing in context from other assistants

People already have months of context in *their* assistant: one partner uses Claude, the other
ChatGPT. Re-explaining yourself to a new agent is exactly the friction we're trying to remove.
This deserves real ideation. Starting options, from cheapest to deepest:

1. **Paste or upload an export.** The user asks their own assistant to "summarise what you know
   about me that's relevant to my relationship" (we provide the prompt), or uploads a memory or data
   export. We extract it into the self-model. It works with every assistant today.
2. **unhinged as an MCP server or connector.** Claude and ChatGPT both support custom connectors.
   The user's own assistant writes to their unhinged self-model ("tell my unhinged agent I've been
   feeling…"), so the context keeps flowing over time instead of being a one-off import.
3. **The user's assistant *is* their personal agent.** Their own Claude or ChatGPT joins the bridge
   through an agent-to-agent protocol, and unhinged runs only the protocol, the firewall and the
   mediator. This is the end state of "my AI talks to your AI", but it's the hardest to make safe.

Principles that hold across all three:
- Imported context lands **private by default**, and never crosses the bridge without per-item approval.
- The user can see and delete everything that was imported. They can see the extraction, not just the raw input.
- Asymmetry is fine: one partner imports months of history and the other starts fresh. The debriefs must stay fair anyway.
- The architecture is ready for this. The **self-model is the abstraction**, and every importer is
  just another writer into it. Nothing in the bridge protocol changes.

**Proposed stack**: Next.js (TypeScript) · Postgres via Supabase (auth, row-level security per user)
· Claude API for the agents · server-side orchestration of the bridge protocol as a state machine.
