/**
 * Errors the service layer throws. Each transport maps them to its own responses: HTTP status
 * codes in `app.ts`, and later MCP tool errors.
 */
export class NotFoundError extends Error {}

/** The client acted on a version that has since changed, e.g. a save from another tab. */
export class ConflictError extends Error {}

export class InvalidInputError extends Error {
  /** A stable code clients can branch on, e.g. INVALID_DOCX. */
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
