import { deriveBlocks, findBlockIdProblems, type TipTapNode } from "@policy-copilot/core";
import { ImportError, importDocx } from "@policy-copilot/importer";
import { InvalidInputError, NotFoundError } from "../errors.ts";
import type { DocumentRepository } from "../repositories/documents.ts";

/** Document use cases, shared by the HTTP routes and (later) the MCP server. */
export const createDocumentService = (documents: DocumentRepository) => {
  const get = async (id: string) => {
    const doc = await documents.get(id);
    if (!doc) throw new NotFoundError(`No document with id ${id}.`);
    return doc;
  };

  const importOrReject = async (bytes: Uint8Array) => {
    try {
      return await importDocx(bytes);
    } catch (error) {
      if (error instanceof ImportError) throw new InvalidInputError("INVALID_DOCX", error.message);
      throw error;
    }
  };

  return {
    list: () => documents.list(),

    get,

    upload: async (file: { name: string; bytes: Uint8Array }) => {
      const imported = await importOrReject(file.bytes);
      const document = await documents.create({
        title: imported.title ?? file.name.replace(/\.docx$/i, ""),
        content: imported.content,
        blocks: imported.blocks,
        source: file.bytes,
        sourceName: file.name,
      });
      return { document, warnings: imported.warnings };
    },

    /** Replaces the content and rebuilds the block index. Ids must be valid and unique. */
    save: async (id: string, content: TipTapNode) => {
      const problems = findBlockIdProblems(content);
      if (problems.length) throw new InvalidInputError("INVALID_BLOCK_IDS", problems.join(" "));
      const doc = await documents.update(id, content, deriveBlocks(content));
      if (!doc) throw new NotFoundError(`No document with id ${id}.`);
      return doc;
    },
  };
};

export type DocumentService = ReturnType<typeof createDocumentService>;
