import { ground, type ModelAnalysis } from "@policy-copilot/core";
import { analysisCacheKey, type AnalysisInput } from "@policy-copilot/llm";
import { NotFoundError } from "../errors.ts";
import type { AnalysisRepository } from "../repositories/analyses.ts";
import type { DocumentRepository } from "../repositories/documents.ts";

/**
 * Maps a document to Annex A controls: reuse a stored analysis when the text, model and prompt
 * are unchanged; otherwise ask the model, ground the result, and store it.
 */
export const createAnalysisService = (deps: {
  documents: DocumentRepository;
  analyses: AnalysisRepository;
  analyser: {
    model: string;
    analyse: (input: AnalysisInput) => Promise<{ analysis: ModelAnalysis; model: string }>;
  };
}) => ({
  analyse: async (documentId: string) => {
    const doc = await deps.documents.get(documentId);
    if (!doc) throw new NotFoundError(`No document with id ${documentId}.`);

    const input = { title: doc.title, blocks: doc.blocks };
    const cacheKey = analysisCacheKey(input, deps.analyser.model);
    const cached = await deps.analyses.find(doc.id, cacheKey);
    if (cached) return cached;

    const { analysis, model } = await deps.analyser.analyse(input);
    const grounded = ground(analysis, doc.blocks);
    return deps.analyses.save({ documentId: doc.id, cacheKey, model, ...grounded });
  },
});

export type AnalysisService = ReturnType<typeof createAnalysisService>;
