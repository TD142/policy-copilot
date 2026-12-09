import type { Block, Control } from "@policy-copilot/core";

/** Bump when the prompt changes so cached analyses from the old prompt are not reused. */
export const PROMPT_VERSION = 1;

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
