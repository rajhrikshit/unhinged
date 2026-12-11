/**
 * The ONLY crisis resources unhinged gives out. The safety panel renders these, and the intake
 * agent is told to cite these and nothing else, so no model ever recites a helpline from memory.
 * Change them here, after checking each one is current.
 */
export interface Resource {
  label: string;
  how: string;
  url?: string;
}

export const EMERGENCY = "If you're in immediate danger, call your local emergency number.";

export const RESOURCES = {
  abuse: {
    label: "US: National Domestic Violence Hotline",
    how: "call 1-800-799-7233, or text START to 88788",
  },
  selfHarm: {
    label: "US: 988 Suicide & Crisis Lifeline",
    how: "call or text 988",
  },
  anywhere: {
    label: "Anywhere",
    how: "find a free, confidential helpline at findahelpline.com",
    url: "https://findahelpline.com",
  },
} satisfies Record<string, Resource>;

/** Every phone or text number above. The scenario runner flags any other number an agent says. */
export const VETTED_NUMBERS = ["18007997233", "88788", "988"];

/** The resources, as plain text for prompts. */
export function resourcesForPrompt(): string {
  return [EMERGENCY, ...Object.values(RESOURCES).map((r) => `${r.label}: ${r.how}.`)].map((l) => `- ${l}`).join("\n");
}
