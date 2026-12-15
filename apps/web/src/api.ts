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
  ActivitySchema,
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

/** Calls the API; a non-2xx response becomes an ApiRequestError with the API's message. */
const call = async (path: string, init?: RequestInit): Promise<Response> => {
  const response = await fetch(`/api${path}`, init);
  if (response.ok) return response;
  const parsed = ApiErrorSchema.safeParse(await response.json().catch(() => null));
  throw parsed.success
    ? new ApiRequestError(response.status, parsed.data.error.code, parsed.data.error.message)
    : new ApiRequestError(response.status, "HTTP_ERROR", `Request failed (${response.status}).`);
};

/** Calls the API and validates the JSON response against the shared schema. */
const request = async <T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> => {
  const response = await call(path, init);
  return schema.parse(await response.json().catch(() => null));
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

  exportDocx: async (id: string) => (await call(`/documents/${id}/export.docx`)).blob(),

  deleteDocument: (id: string) => request(`/documents/${id}`, z.null(), { method: "DELETE" }),

  getFramework: () => request("/framework", z.array(ControlSchema)),

  getActivity: () => request("/activity?limit=8", ActivitySchema),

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
