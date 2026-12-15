import { buildActivity, type ActivityItem } from "@policy-copilot/core";
import type { AnalysisRepository } from "../repositories/analyses.ts";
import type { DocumentRepository } from "../repositories/documents.ts";

/** What happened recently across all policies: imports, edits and analyses. */
export const createActivityService = (deps: {
  documents: DocumentRepository;
  analyses: AnalysisRepository;
}) => ({
  recent: async (limit: number): Promise<ActivityItem[]> => {
    const [docs, analyses] = await Promise.all([
      deps.documents.list(),
      deps.analyses.recent(limit),
    ]);
    return buildActivity(docs, analyses, limit);
  },
});

export type ActivityService = ReturnType<typeof createActivityService>;
