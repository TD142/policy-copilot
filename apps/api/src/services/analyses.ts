import {
  ground,
  type LatestAnalysis,
  type ModelAnalysis,
  type PolicyDocument,
} from "@policy-copilot/core";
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
}) => {
  const getDocument = async (documentId: string) => {
    const doc = await deps.documents.get(documentId);
    if (!doc) throw new NotFoundError(`No document with id ${documentId}.`);
    return doc;
  };
  const cacheKeyOf = (doc: PolicyDocument) =>
    analysisCacheKey({ title: doc.title, blocks: doc.blocks }, deps.analyser.model);

  return {
    analyse: async (documentId: string) => {
      const doc = await getDocument(documentId);
      const input = { title: doc.title, blocks: doc.blocks };
      const cacheKey = cacheKeyOf(doc);
      const cached = await deps.analyses.find(doc.id, cacheKey);
      if (cached) return cached;

      const { analysis, model } = await deps.analyser.analyse(input);
      const grounded = ground(analysis, doc.blocks);
      return deps.analyses.save({ documentId: doc.id, cacheKey, model, ...grounded });
    },

    /** The analysis of the current text if there is one, else the last one (stale). No model call. */
    latest: async (documentId: string): Promise<LatestAnalysis> => {
      const doc = await getDocument(documentId);
      const current = await deps.analyses.find(doc.id, cacheKeyOf(doc));
      if (current) return { analysis: current, current: true };
      return { analysis: await deps.analyses.latest(doc.id), current: false };
    },
  };
};

export type AnalysisService = ReturnType<typeof createAnalysisService>;
