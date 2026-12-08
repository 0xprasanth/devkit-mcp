import { DrizzleError, DrizzleQueryError } from "drizzle-orm/errors";

type ErrorCode =
  | "NOT_FOUND"
  | "INVALID_OPERATION"
  | "OVERVIEW_MISSING"
  | "INVALID_PROJECT_ROOT"
  | "STORAGE_ERROR"
  | "INTERNAL_ERROR";

type ErrorDetails = Record<string, string | number>;

/** Carry a client-safe message and context while retaining the original cause internally. */
export class ProjectMindError extends Error {
  readonly code: ErrorCode;
  readonly details?: ErrorDetails;

  constructor(code: ErrorCode, message: string, details?: ErrorDetails, cause?: unknown) {
    super(message, { cause });
    this.name = "ProjectMindError";
    this.code = code;
    this.details = details;
  }
}

/** Read a platform error code without exposing implementation details. */
export function platformErrorCode(error: unknown) {
  return error instanceof Error && "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;
}

/** Report the type and ID of a missing record. */
export function missingRecord(entity: "knowledge" | "decision" | "task", id: number) {
  return new ProjectMindError("NOT_FOUND", `Unknown ${entity} ID ${id}`, { entity, id });
}

/** Serialize expected failures and redact native, database, and unexpected error messages. */
export function errorPayload(cause: unknown) {
  if (cause instanceof ProjectMindError) {
    const { code, message, details } = cause;
    return { error: { code, message, ...(details && { details }) } };
  }
  if (cause instanceof DrizzleQueryError || cause instanceof DrizzleError ||
      platformErrorCode(cause)?.startsWith("ERR_SQLITE_")) {
    return { error: { code: "STORAGE_ERROR", message: "Could not access the ProjectMind database." } };
  }
  return { error: { code: "INTERNAL_ERROR", message: "An unexpected ProjectMind error occurred." } };
}
