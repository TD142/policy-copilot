import { deriveBlocks, findBlockIdProblems, type TipTapNode } from "@policy-copilot/core";
import { exportDocx } from "@policy-copilot/exporter";
import { ImportError, importDocx } from "@policy-copilot/importer";
import { ConflictError, InvalidInputError, NotFoundError } from "../errors.ts";
import type { DocumentRepository } from "../repositories/documents.ts";

/** Document use cases, shared by the HTTP routes and the MCP server. */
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

    /** The title is part of what the model sees, so renaming makes the analysis stale. */
    rename: async (id: string, title: string) => {
      const doc = await documents.rename(id, title);
      if (!doc) throw new NotFoundError(`No document with id ${id}.`);
      return doc;
    },

    /** The saved content as a Word file, named after the policy. */
    exportDocx: async (id: string) => {
      const doc = await get(id);
      return { filename: `${doc.title}.docx`, bytes: await exportDocx(doc.content) };
    },

    remove: async (id: string) => {
      if (!(await documents.remove(id))) throw new NotFoundError(`No document with id ${id}.`);
    },

    /**
     * Replaces the content and rebuilds the block index. Ids must be valid and unique, and the
     * document must not have been saved since `baseUpdatedAt` (e.g. from another tab).
     */
    save: async (id: string, content: TipTapNode, baseUpdatedAt: string) => {
      const problems = findBlockIdProblems(content);
      if (problems.length) throw new InvalidInputError("INVALID_BLOCK_IDS", problems.join(" "));
      const result = await documents.update(id, content, deriveBlocks(content), baseUpdatedAt);
      if (result === "missing") throw new NotFoundError(`No document with id ${id}.`);
      if (result === "stale") {
        throw new ConflictError(
          "This policy has been saved somewhere else (another tab?) since you opened it. Reload to get the latest version; your changes here have not been saved.",
        );
      }
      return result;
    },
  };
};

export type DocumentService = ReturnType<typeof createDocumentService>;
