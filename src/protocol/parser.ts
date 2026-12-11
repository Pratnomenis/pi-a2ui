import { StringDecoder } from "node:string_decoder";
import { type Configuration, configuration } from "../config/configuration.js";
import { fail } from "./errors.js";
import type { Message } from "./types.js";
import { validateMessages } from "./validator.js";

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return fail("INVALID_JSON", "Malformed or incomplete JSON");
  }
}
export function decodeMessages(input: unknown, maxMessageBytes: number): unknown[] {
  if (typeof input !== "string") return Array.isArray(input) ? input : [input];
  if (Buffer.byteLength(input) > maxMessageBytes) fail("RESOURCE_LIMIT", "Message batch too large");
  const trimmed = input.trim();
  let decoded: unknown;
  try {
    decoded = JSON.parse(trimmed);
  } catch {
    // A JSONL stream can have multiple roots.
    return trimmed
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map(parse);
  }
  return Array.isArray(decoded) ? decoded : [decoded];
}

export function parseMessages(input: unknown, options: Partial<Configuration> = {}): Message[] {
  const limits = configuration(options);
  return validateMessages(decodeMessages(input, limits.maxMessageBytes), limits);
}
/** JSONL framing is a transport helper, not SSE parsing. Byte chunks retain UTF-8 boundaries. */
export class JsonlParser {
  private buffer = "";
  private decoder = new StringDecoder("utf8");
  private ended = false;
  private readonly limits: Configuration;
  constructor(options: Partial<Configuration> = {}) {
    this.limits = configuration(options);
  }
  push(chunk: string | Uint8Array): Message[] {
    if (this.ended) fail("DISPOSED", "Parser already finished");
    this.buffer += typeof chunk === "string" ? chunk : this.decoder.write(Buffer.from(chunk));
    const lines = this.buffer.split("\n");
    this.buffer = lines.pop() ?? "";
    if (
      Buffer.byteLength(this.buffer) > this.limits.maxMessageBytes ||
      lines.length > this.limits.maxPendingMessages
    )
      fail("RESOURCE_LIMIT", "Transport buffer limit exceeded");
    return lines.filter((line) => line.trim()).flatMap((line) => parseMessages(line, this.limits));
  }
  finish(): Message[] {
    if (this.ended) fail("DISPOSED", "Parser already finished");
    this.ended = true;
    this.buffer += this.decoder.end();
    const tail = this.buffer.trim();
    this.buffer = "";
    return tail ? parseMessages(tail, this.limits) : [];
  }
}
