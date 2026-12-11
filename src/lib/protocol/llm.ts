import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { ChatTurn } from "./schemas";

export type Effort = "low" | "medium" | "high";

/** Which protocol step is calling. Used for logging, and by the fake LLM to pick fixtures. */
export type Step = "intake" | "screen" | "draft" | "reflect" | "check" | "mediate" | "debrief";

export interface LLM {
  chat(opts: { step: Step; system: string; messages: ChatTurn[]; effort?: Effort }): Promise<string>;
  structured<S extends z.ZodType>(opts: {
    step: Step;
    system: string;
    prompt: string;
    schema: S;
    effort?: Effort;
  }): Promise<z.infer<S>>;
}

export class LLMRefusalError extends Error {}

const MODEL = "claude-opus-5-5";
// Server-side fallback: if a safety classifier declines, the API retries on a fallback model
// inside the same call instead of failing the whole bridge.
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };

export interface Usage {
  step: Step;
  inputTokens: number;
  outputTokens: number;
}

export class AnthropicLLM implements LLM {
  constructor(
    private client = new Anthropic(),
    /** Called after every request, e.g. by the scenario runner to report cost per step. */
    private onUsage?: (u: Usage) => void,
  ) {}

  private report(step: Step, usage: { input_tokens: number; output_tokens: number }) {
    this.onUsage?.({ step, inputTokens: usage.input_tokens, outputTokens: usage.output_tokens });
  }

  async chat({ step, system, messages, effort = "medium" }: Parameters<LLM["chat"]>[0]): Promise<string> {
    const res = await this.client.beta.messages.create({
      ...FALLBACK,
      model: MODEL,
      max_tokens: 16000,
      system,
      messages,
      output_config: { effort },
    });
    this.report(step, res.usage);
    if (res.stop_reason === "refusal") throw new LLMRefusalError("The model declined to respond.");
    return res.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("")
      .trim();
  }

  async structured<S extends z.ZodType>({
    step,
    system,
    prompt,
    schema,
    effort = "high",
  }: Parameters<LLM["structured"]>[0] & { schema: S }): Promise<z.infer<S>> {
    const res = await this.client.beta.messages.parse({
      ...FALLBACK,
      model: MODEL,
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort, format: betaZodOutputFormat(schema) },
    });
    this.report(step, res.usage);
    if (res.stop_reason === "refusal") throw new LLMRefusalError("The model declined to respond.");
    if (res.parsed_output == null) throw new Error("Structured output failed to parse.");
    return res.parsed_output as z.infer<S>;
  }
}
