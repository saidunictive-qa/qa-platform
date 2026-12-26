import type { CaseStatus, Priority, TestCase } from "@prisma/client";
import ExcelJS from "exceljs";
import { HttpError } from "./errors.ts";

export const MAX_ROWS = 2000;

const columns = [
  { key: "code", header: "ID", width: 18, aliases: ["test case id", "tc id", "id test case"] },
  { key: "module", header: "Modul", width: 18, aliases: ["module"] },
  { key: "scenario", header: "Skenario", width: 40, aliases: ["scenario", "test scenario", "test case", "judul", "title"] },
  { key: "preconditions", header: "Prasyarat", width: 30, aliases: ["pre-condition", "precondition", "preconditions"] },
  { key: "steps", header: "Langkah", width: 40, aliases: ["steps", "test steps", "test step"] },
  { key: "testData", header: "Data Uji", width: 25, aliases: ["test data"] },
  { key: "expected", header: "Hasil Harapan", width: 40, aliases: ["expected result", "expected"] },
  { key: "actual", header: "Hasil Aktual", width: 40, aliases: ["actual result", "actual"] },
  { key: "status", header: "Status", width: 12, aliases: [] },
  { key: "priority", header: "Prioritas", width: 12, aliases: ["priority"] },
  { key: "notes", header: "Catatan", width: 30, aliases: ["notes", "remarks"] },
] as const;

export type Column = (typeof columns)[number]["key"];
export type SheetRow = { row: number; values: Partial<Record<Column, string>> };

export const statusText: Record<CaseStatus, string> = { NOT_RUN: "Belum", PASS: "Pass", FAIL: "Fail", BLOCKED: "Blocked" };
const priorityText: Record<Priority, string> = { CRITICAL: "Critical", HIGH: "High", MEDIUM: "Medium", LOW: "Low" };

export const parseStatus = (value: string) =>
  ({ belum: "NOT_RUN", "not run": "NOT_RUN", pass: "PASS", passed: "PASS", fail: "FAIL", failed: "FAIL", blocked: "BLOCKED" })[
    value.toLowerCase()
  ] as CaseStatus | undefined;

export const parsePriority = (value: string) =>
  (Object.keys(priorityText) as Priority[]).find((p) => p === value.toUpperCase());

export async function buildWorkbook(cases: TestCase[], sheetName: string) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map(({ key, header, width }) => ({ key, header, width }));
  for (const c of cases) sheet.addRow({ ...c, status: statusText[c.status], priority: priorityText[c.priority] });
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.eachRow((row) => (row.alignment = { vertical: "top", wrapText: true }));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function cellText(cell: ExcelJS.Cell) {
  try {
    return String(cell.text ?? "").trim();
  } catch {
    return "";
  }
}

const columnFor = (header: string) =>
  columns.find((c) => c.header.toLowerCase() === header || (c.aliases as readonly string[]).includes(header))?.key;

export async function parseWorkbook(file: Buffer): Promise<SheetRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file as unknown as ArrayBuffer);
  } catch {
    throw new HttpError(400, "File bukan .xlsx yang valid");
  }
  const sheet = workbook.worksheets[0];

  // header may sit below title rows
  for (let header = 1; header <= Math.min(10, sheet?.rowCount ?? 0); header++) {
    const found = new Map<Column, number>();
    sheet.getRow(header).eachCell((cell, index) => {
      const key = columnFor(cellText(cell).toLowerCase());
      if (key && !found.has(key)) found.set(key, index);
    });
    if (!found.has("scenario")) continue;

    if (sheet.rowCount - header > MAX_ROWS) throw new HttpError(400, `Maksimal ${MAX_ROWS} baris per import`);
    const rows: SheetRow[] = [];
    for (let row = header + 1; row <= sheet.rowCount; row++) {
      const values: SheetRow["values"] = {};
      for (const [key, index] of found) {
        const text = cellText(sheet.getRow(row).getCell(index));
        if (text) values[key] = text;
      }
      if (Object.keys(values).length) rows.push({ row, values });
    }
    return rows;
  }
  throw new HttpError(400, "Kolom Skenario tidak ditemukan di 10 baris pertama");
}
