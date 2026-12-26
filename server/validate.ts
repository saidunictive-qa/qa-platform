import { z } from "zod";

// blocks javascript: links and tokens embedded in repo urls
export const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return /^https?:$/.test(url.protocol) && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Link harus http/https tanpa username atau password");

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal salah").nullable();

export const toDate = (value: string | null | undefined) => (value ? new Date(value) : value);
