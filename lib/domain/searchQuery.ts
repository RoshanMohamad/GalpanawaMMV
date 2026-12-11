/**
 * Decide what a search box entry looks like (R-25–R-27). Pure; the server uses the hints to pick
 * which fields to match first, but every field is still searched so nothing is missed.
 */
import { normalizeNic, parseNic } from "./nic";

export type QueryKind = "empty" | "nic" | "number" | "admission" | "name";

export type QueryInfo = {
  kind: QueryKind;
  /** The trimmed text as typed. */
  text: string;
  /** Uppercased, spaces removed — what NIC columns store. */
  nic: string;
  /** Words of the name, 2+ letters or any word when it is the only one. */
  words: string[];
};

export function classifyQuery(raw: string): QueryInfo {
  const text = raw.trim().replace(/\s+/g, " ");
  const nic = normalizeNic(text);
  const words = text.split(" ").filter((w) => w.length > 0);
  if (!text) return { kind: "empty", text, nic, words: [] };
  if (parseNic(text)) return { kind: "nic", text, nic, words };
  if (/^\d{4,}$/.test(text)) return { kind: "number", text, nic, words }; // index numbers, long admission numbers, partial NICs
  if (/\d/.test(text) && !/\s/.test(text)) return { kind: "admission", text, nic, words }; // 2018/044, DEMO-2018-0001
  return { kind: "name", text, nic, words };
}

/** Escape % and _ so user text is matched literally inside LIKE patterns. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
