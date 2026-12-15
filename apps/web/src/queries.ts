import type { Analysis, LatestAnalysis, PolicyDocument, TipTapNode } from "@policy-copilot/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api.ts";

const keys = {
  documents: ["documents"] as const,
  document: (id: string) => ["documents", id] as const,
  analysis: (id: string) => ["documents", id, "analysis"] as const,
  framework: ["framework"] as const,
  coverage: ["coverage"] as const,
  activity: ["activity"] as const,
};

/** Anything that adds, changes or removes a policy or an analysis moves these. */
const refreshOverview = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.coverage }),
    queryClient.invalidateQueries({ queryKey: keys.activity }),
  ]);

export const useDocuments = () =>
  useQuery({ queryKey: keys.documents, queryFn: api.listDocuments });

export const useDocument = (id: string) =>
  useQuery({ queryKey: keys.document(id), queryFn: () => api.getDocument(id) });

export const useUploadDocument = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.uploadDocument,
    onSuccess: ({ document }) => {
      queryClient.setQueryData(keys.document(document.id), document);
      void refreshOverview(queryClient);
      return queryClient.invalidateQueries({ queryKey: keys.documents, exact: true });
    },
  });
};

export const useSaveDocument = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: TipTapNode) => {
      // The version this tab last loaded or saved; the server refuses the save if it has moved on.
      const base = queryClient.getQueryData<PolicyDocument>(keys.document(id))?.updatedAt;
      if (!base) throw new Error("The document has not loaded yet.");
      return api.saveDocument(id, content, base);
    },
    onSuccess: (saved: PolicyDocument) => {
      queryClient.setQueryData(keys.document(id), saved);
      return Promise.all([
        refreshOverview(queryClient),
        queryClient.invalidateQueries({ queryKey: keys.documents, exact: true }),
        // The text may have changed, which makes the stored analysis stale.
        queryClient.invalidateQueries({ queryKey: keys.analysis(id) }),
      ]);
    },
  });
};

export const useRenameDocument = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (title: string) => api.renameDocument(id, title),
    onSuccess: (document) => {
      queryClient.setQueryData(keys.document(id), document);
      // The title is part of the analysis input, so the stored analysis is now stale.
      void queryClient.invalidateQueries({ queryKey: keys.analysis(id) });
      void refreshOverview(queryClient);
      return queryClient.invalidateQueries({ queryKey: keys.documents, exact: true });
    },
  });
};

export const useDeleteDocument = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.deleteDocument(id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: keys.document(id) });
      void refreshOverview(queryClient);
      // Not awaited, so the caller's onSuccess (closing its dialog) runs before the refetch
      // removes the deleted row.
      void queryClient.invalidateQueries({ queryKey: keys.documents, exact: true });
    },
  });
};

/** The framework never changes while the app is open. */
export const useFramework = () =>
  useQuery({ queryKey: keys.framework, queryFn: api.getFramework, staleTime: Infinity });

/** Recent imports, edits and analyses; refreshed by every mutation that makes one. */
export const useActivity = () => useQuery({ queryKey: keys.activity, queryFn: api.getActivity });

/** Refetched whenever the page opens, so it reflects analyses run since. */
export const useCoverage = () => useQuery({ queryKey: keys.coverage, queryFn: api.getCoverage });

export const useLatestAnalysis = (id: string) =>
  useQuery({ queryKey: keys.analysis(id), queryFn: () => api.getLatestAnalysis(id) });

/** One per control: each gap or mapping in the panel drafts its own suggestion. */
export const useSuggest = (id: string, controlId: string) =>
  useMutation({ mutationFn: () => api.suggest(id, controlId) });

export const useAnalyseDocument = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.analyseDocument(id),
    onSuccess: (analysis: Analysis) => {
      queryClient.setQueryData<LatestAnalysis>(keys.analysis(id), { analysis, current: true });
      void refreshOverview(queryClient);
    },
  });
};
