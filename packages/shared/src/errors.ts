export class ForgeError extends Error {
  readonly suggestion?: string;
  readonly cause?: unknown;

  constructor(message: string, options: { suggestion?: string; cause?: unknown } = {}) {
    super(message);
    this.name = "ForgeError";
    this.suggestion = options.suggestion;
    this.cause = options.cause;
  }
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
