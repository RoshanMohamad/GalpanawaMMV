import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const COST = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Temporary password for new users and resets, e.g. "k7mq-3hxp-9tdw". Shown once to the Principal;
 * the user must change it at first sign-in. No look-alike characters (0/o, 1/l/i).
 */
export function generateTempPassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  for (;;) {
    const bytes = randomBytes(12);
    const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
    const pw = `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
    if (/\d/.test(pw) && /[a-z]/.test(pw)) return pw;
  }
}

// A genuine hash of a random value, created once per process. Compared against when the
// username does not exist, so "no such user" takes as long as "wrong password".
let dummyHash: Promise<string> | undefined;

export async function verifyAgainstDummy(plain: string): Promise<false> {
  dummyHash ??= bcrypt.hash(randomBytes(16).toString("hex"), COST);
  await bcrypt.compare(plain, await dummyHash);
  return false;
}
