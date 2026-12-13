import type { Block, Control, Mapping } from "@policy-copilot/core";

/**
 * Bump when the prompt or the grounding rules change, so stored analyses made the old way are
 * not reused. (2: grounding drops repeat mappings and gaps for mapped controls.)
 */
export const PROMPT_VERSION = 2;

/**
 * The instructions and the control list. Identical for every document, so it is sent as a
 * cached system prompt; anything that varies belongs in the user message.
 */
export const buildSystemPrompt = (controls: readonly Control[]) =>
  `You map an organisation's information security policy to ISO/IEC 27001:2022 Annex A controls.

The policy arrives as numbered blocks, one per line: [block id] (block type) text.

Rules:
- Use only control ids from the list below.
- Cite only block ids that appear in the policy. Every mapping needs at least one citation. Cite the blocks that state the requirement, not just the heading above them.
- coverage is "covered" when the cited text sets a requirement that addresses the control, and "partial" when it addresses only part of it or is too vague to act on.
- Prefer fewer, well-cited mappings over many weak ones. Do not map a control because a word happens to match.
- gaps are controls that a policy with this scope would be expected to address but does not. Leave out controls outside the policy's scope.
- rationale and reason are at most two sentences, in British English, and say what the policy does or does not require.

Annex A controls (id, theme, title):
${controls.map((c) => `${c.id} | ${c.theme} | ${c.title}`).join("\n")}`;

export const buildUserMessage = (title: string, blocks: readonly Block[]) =>
  `Policy: ${title}

${blocks.map((b) => `[${b.id}] (${b.type}) ${b.text}`).join("\n")}`;

/** Instructions for drafting wording that addresses one control. Same for every request. */
export const SUGGESTION_SYSTEM_PROMPT = `You help an organisation improve its information security policy so that it addresses a specific ISO/IEC 27001:2022 Annex A control.

The policy arrives as numbered blocks, one per line: [block id] (block type) text.

Propose exactly one change:
- "replace" rewrites one existing paragraph or list item (never a heading) when that block already partly addresses the control. Keep what it already requires and add what is missing.
- "insert" adds one new paragraph after an existing block when nothing in the policy addresses the control. Anchor it after the block it belongs with, usually the last block of the most relevant section.

Rules:
- anchorBlockId must be a block id that appears in the policy.
- text is policy wording that fits the document: the same voice, defined terms and owners (roles, teams) as the rest of the policy. State concrete, checkable requirements. At most three sentences. No headings, numbering or markdown.
- Do not invent facts about the organisation (systems, suppliers, figures) that the policy does not support; use its existing roles and terms.
- rationale is one sentence, in British English, saying how the change addresses the control.
- Write in British English.`;

export const buildSuggestionMessage = (
  title: string,
  blocks: readonly Block[],
  control: Control,
  current: Mapping | undefined,
) =>
  `${buildUserMessage(title, blocks)}

Control: ${control.id} ${control.title} (${control.theme})
${
  current
    ? `The policy partly addresses it (blocks ${current.citations.join(", ")}): ${current.rationale}`
    : "The policy does not address it yet."
}`;
