import {
  buildActivity,
  buildCoverage,
  checkSuggestion,
  controls,
  ground,
  type ActivityItem,
  type Coverage,
  type LatestAnalysis,
  type ModelAnalysis,
  type ModelSuggestion,
  type PolicyDocument,
  type Suggestion,
} from "@policy-copilot/core";
import {
  AnalysisFailedError,
  analysisCacheKey,
  type AnalysisInput,
  type SuggestionInput,
} from "@policy-copilot/llm";
import { InvalidInputError, NotFoundError } from "../errors.ts";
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
    suggest: (input: SuggestionInput) => Promise<{ suggestion: ModelSuggestion; model: string }>;
  };
}) => {
  const getDocument = async (documentId: string) => {
    const doc = await deps.documents.get(documentId);
    if (!doc) throw new NotFoundError(`No document with id ${documentId}.`);
    return doc;
  };
  const cacheKeyOf = (doc: Pick<PolicyDocument, "title" | "blocks">) =>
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

    /** Imports, edits and analyses across all policies, newest first. */
    activity: async (limit: number): Promise<ActivityItem[]> => {
      const [docs, recent] = await Promise.all([
        deps.documents.list(),
        deps.analyses.recent(limit),
      ]);
      return buildActivity(docs, recent, limit);
    },

    /**
     * Annex A coverage across every policy's latest analysis. No model call: a policy that was
     * never analysed counts as saying nothing, and a stale analysis is used but flagged.
     */
    coverage: async (): Promise<Coverage> => {
      const [docs, latest] = await Promise.all([
        deps.documents.listBlocks(),
        deps.analyses.latestPerDocument(),
      ]);
      const byDocument = new Map(latest.map((a) => [a.documentId, a]));
      return buildCoverage(
        docs.map((doc) => {
          const analysis = byDocument.get(doc.id);
          return {
            id: doc.id,
            title: doc.title,
            analysis: analysis
              ? {
                  mappings: analysis.mappings,
                  gaps: analysis.gaps,
                  current: analysis.cacheKey === cacheKeyOf(doc),
                  createdAt: analysis.createdAt,
                }
              : null,
          };
        }),
      );
    },

    /** The analysis of the current text if there is one, else the last one (stale). No model call. */
    latest: async (documentId: string): Promise<LatestAnalysis> => {
      const doc = await getDocument(documentId);
      const current = await deps.analyses.find(doc.id, cacheKeyOf(doc));
      if (current) return { analysis: current, current: true };
      return { analysis: await deps.analyses.latest(doc.id), current: false };
    },

    /**
     * Drafts wording that addresses one control in the saved text. If the current analysis maps
     * the control, the model is told what the policy already says. Nothing is stored.
     */
    suggest: async (documentId: string, controlId: string): Promise<Suggestion> => {
      const doc = await getDocument(documentId);
      const control = controls.find((c) => c.id === controlId);
      if (!control)
        throw new InvalidInputError("UNKNOWN_CONTROL", `No Annex A control ${controlId}.`);

      const analysis = await deps.analyses.find(doc.id, cacheKeyOf(doc));
      const current = analysis?.mappings.find((m) => m.controlId === controlId);
      const { suggestion, model } = await deps.analyser.suggest({
        title: doc.title,
        blocks: doc.blocks,
        control,
        current,
      });

      const problem = checkSuggestion(suggestion, doc.blocks);
      if (problem) throw new AnalysisFailedError(`The suggestion could not be used: ${problem}.`);
      return { ...suggestion, controlId, model };
    },
  };
};

export type AnalysisService = ReturnType<typeof createAnalysisService>;
