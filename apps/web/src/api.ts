import {
  AnalysisSchema,
  ApiErrorSchema,
  ControlSchema,
  CoverageSchema,
  LatestAnalysisSchema,
  SuggestionSchema,
  DocumentSummarySchema,
  PolicyDocumentSchema,
  UploadResultSchema,
  type TipTapNode,
} from "@policy-copilot/core";
import { z } from "zod";

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Calls the API and validates the response against the shared schema. */
const request = async <T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> => {
  const response = await fetch(`/api${path}`, init);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(body);
    throw parsed.success
      ? new ApiRequestError(response.status, parsed.data.error.code, parsed.data.error.message)
      : new ApiRequestError(response.status, "HTTP_ERROR", `Request failed (${response.status}).`);
  }
  return schema.parse(body);
};

export const api = {
  listDocuments: () => request("/documents", z.array(DocumentSummarySchema)),

  getDocument: (id: string) => request(`/documents/${id}`, PolicyDocumentSchema),

  uploadDocument: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request("/documents", UploadResultSchema, { method: "POST", body: form });
  },

  saveDocument: (id: string, content: TipTapNode, baseUpdatedAt: string) =>
    request(`/documents/${id}`, PolicyDocumentSchema, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, baseUpdatedAt }),
    }),

  getCoverage: () => request("/coverage", CoverageSchema),

  renameDocument: (id: string, title: string) =>
    request(`/documents/${id}`, PolicyDocumentSchema, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }),

  deleteDocument: (id: string) => request(`/documents/${id}`, z.null(), { method: "DELETE" }),

  getFramework: () => request("/framework", z.array(ControlSchema)),

  getLatestAnalysis: (id: string) => request(`/documents/${id}/analysis`, LatestAnalysisSchema),

  analyseDocument: (id: string) =>
    request(`/documents/${id}/analyse`, AnalysisSchema, { method: "POST" }),

  suggest: (id: string, controlId: string) =>
    request(`/documents/${id}/suggestions`, SuggestionSchema, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ controlId }),
    }),
};
