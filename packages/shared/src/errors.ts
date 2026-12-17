export class ForgeError extends Error {
  /** A stable identifier for the kind of failure, such as INPUT_NOT_FOUND, for scripts and agents. */
  readonly code: string;
  readonly suggestion?: string;
  readonly cause?: unknown;

  constructor(message: string, options: { code?: string; suggestion?: string; cause?: unknown } = {}) {
    super(message);
    this.name = "ForgeError";
    this.code = options.code ?? "FORGE_ERROR";
    this.suggestion = options.suggestion;
    this.cause = options.cause;
  }
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
