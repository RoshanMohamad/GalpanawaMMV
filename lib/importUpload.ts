import "server-only";
import { UserFacingError } from "@/lib/actions";

const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

/** Checks the uploaded .xlsx (type and size) and reads the "Check only" box. */
export async function readUpload(fd: FormData): Promise<{ name: string; buffer: Buffer; dryRun: boolean }> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) throw new UserFacingError("Choose the filled Excel file (.xlsx).");
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw new UserFacingError("Only .xlsx files are supported. Save the sheet as Excel Workbook.");
  if (file.size > MAX_BYTES) throw new UserFacingError("The file is larger than 5 MB. Split it by year.");
  return { name: file.name, buffer: Buffer.from(await file.arrayBuffer()), dryRun: fd.get("dryRun") === "on" };
}

/** Wraps the sheet reader so a broken file gives a friendly message. */
export async function safeRead<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch {
    throw new UserFacingError("Could not read that file. Is it a valid .xlsx made from the template?");
  }
}

/** "1 row", "3 rows" — counts in import messages. */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
