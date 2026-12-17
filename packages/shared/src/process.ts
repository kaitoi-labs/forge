import { stripVTControlCharacters } from "node:util";
import { execa, type ExecaError, type Options } from "execa";
import { ForgeError } from "./errors.js";

export interface CommandProbeResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const failureTailLines = 20;
let streamOutput = false;
/** Where streamed subprocess output goes: stdout, or stderr when stdout carries JSON. */
let streamFd: 1 | 2 = 1;

/**
 * When enabled (`--verbose`), subprocess output is shown live as well as captured. With
 * `toStderr` (`--json`), it goes to stderr so stdout holds only Forge's JSON result.
 */
export function setProcessOutputStreaming(enabled: boolean, options: { toStderr?: boolean } = {}): void {
  streamOutput = enabled;
  streamFd = options.toStderr ? 2 : 1;
}

/** Stdio for a subprocess the user watches and answers, such as `cap run`. */
export function interactiveStdio(): Options {
  return { stdin: "inherit", stdout: streamFd === 1 ? "inherit" : 2, stderr: "inherit" };
}

export async function run(command: string, args: string[], options: Options = {}): Promise<string> {
  const result = await execute(command, args, options);
  return String(result.stdout ?? "");
}

/** Runs a command and returns its raw stdout, for binary output such as screenshots. */
export async function runBuffer(command: string, args: string[], options: Options = {}): Promise<Buffer> {
  const result = await execute(command, args, { ...options, encoding: "buffer" });
  return Buffer.from(result.stdout as unknown as Uint8Array);
}

async function execute(command: string, args: string[], options: Options) {
  const capture: Options = options.stdio === undefined && options.stdout === undefined
    ? {
      all: true,
      ...(streamOutput ? { stdout: ["pipe", streamFd === 1 ? "inherit" : 2], stderr: ["pipe", "inherit"] } : {})
    } as Options
    : {};

  try {
    return await execa(command, args, {
      preferLocal: true,
      reject: true,
      ...capture,
      ...options
    });
  } catch (error) {
    const failure = error as ExecaError;
    const title = failure.timedOut
      ? `Command timed out after ${Math.round(Number(options.timeout ?? 0) / 1000)}s: ${command} ${args.join(" ")}`
      : `Command failed: ${command} ${args.join(" ")}`;
    throw new ForgeError(title, {
      code: failure.timedOut ? "COMMAND_TIMED_OUT" : "COMMAND_FAILED",
      suggestion: summarizeFailure(failure),
      cause: error
    });
  }
}

/**
 * Tools such as the Capacitor CLI print their errors on stdout, so the failure summary
 * uses the combined output, keeping the last lines where the cause usually is.
 */
export function summarizeFailure(error: { all?: unknown; stdout?: unknown; stderr?: unknown; shortMessage?: string }): string {
  const combined = error.all ?? [error.stderr, error.stdout].filter(Boolean).join("\n");
  const lines = stripVTControlCharacters(String(combined ?? ""))
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return error.shortMessage || "Run with --verbose to see the command output.";
  }

  const tail = lines.slice(-failureTailLines);
  return lines.length > tail.length
    ? [`(last ${tail.length} of ${lines.length} lines; run with --verbose for all of them)`, ...tail].join("\n")
    : tail.join("\n");
}

export async function runOptional(command: string, args: string[]): Promise<string | undefined> {
  try {
    return await run(command, args);
  } catch {
    return undefined;
  }
}

export async function probe(command: string, args: string[], options: Options = {}): Promise<CommandProbeResult | undefined> {
  try {
    const result = await execa(command, args, {
      preferLocal: true,
      reject: false,
      ...options
    });
    // A command that couldn't start (not installed) has no exit code. Reading that as 0 made
    // missing tools look installed.
    if (result.exitCode === undefined) return undefined;
    return {
      stdout: String(result.stdout ?? ""),
      stderr: String(result.stderr ?? ""),
      exitCode: Number(result.exitCode ?? 0)
    };
  } catch {
    return undefined;
  }
}
