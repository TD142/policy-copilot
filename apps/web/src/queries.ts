import type { PolicyDocument, TipTapNode } from "@policy-copilot/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api.ts";

const keys = {
  documents: ["documents"] as const,
  document: (id: string) => ["documents", id] as const,
};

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
      return queryClient.invalidateQueries({ queryKey: keys.documents, exact: true });
    },
  });
};

export const useSaveDocument = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: TipTapNode) => api.saveDocument(id, content),
    onSuccess: (saved: PolicyDocument) => {
      queryClient.setQueryData(keys.document(id), saved);
      return queryClient.invalidateQueries({ queryKey: keys.documents, exact: true });
    },
  });
};
