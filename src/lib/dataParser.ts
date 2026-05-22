import Papa from "papaparse";
import readXlsxFile from "read-excel-file/browser";
import type { DataMapping, DataQuality, NormalizedRecord } from "@/types/segmentation";

const COLUMN_CANDIDATES: Record<keyof DataMapping, string[]> = {
  customerId: [
    "customer_id",
    "customerid",
    "customer",
    "client_id",
    "clientid",
    "user_id",
    "userid",
    "account_id",
    "accountid",
    "email",
  ],
  orderId: ["order_id", "orderid", "transaction_id", "transactionid", "invoice_id", "invoiceid", "txn_id"],
  orderDate: ["order_date", "orderdate", "date", "transaction_date", "purchased_at", "purchase_date", "created_at"],
  revenue: [
    "revenue",
    "amount",
    "total",
    "total_spent",
    "totalspent",
    "order_value",
    "ordervalue",
    "gmv",
    "sales",
  ],
  orderCount: ["order_count", "ordercount", "purchase_count", "frequency", "orders"],
};

export interface ParsedDataset {
  records: NormalizedRecord[];
  quality: DataQuality;
}

const normalizeHeader = (value: string) =>
  value
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .trim();

const parseDateValue = (value: unknown): Date | null => {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  if (typeof value === "number" && value > 25569 && value < 80000) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const result = new Date(excelEpoch.getTime() + value * 24 * 60 * 60 * 1000);
    return Number.isNaN(result.getTime()) ? null : result;
  }

  const parsed = new Date(String(value));
  if (!Number.isNaN(parsed.getTime())) return parsed;

  return null;
};

const parseNumber = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value === null || value === undefined) return 0;

  const cleaned = String(value).replace(/[$,\s]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
};

const parsePositiveInt = (value: unknown, fallback = 1): number => {
  const parsed = Math.floor(parseNumber(value));
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
};

const inferMapping = (headers: string[]): DataMapping => {
  const normalized = headers.map((header) => ({
    raw: header,
    normalized: normalizeHeader(header),
  }));

  const mapping: DataMapping = {};

  (Object.keys(COLUMN_CANDIDATES) as (keyof DataMapping)[]).forEach((field) => {
    const aliases = COLUMN_CANDIDATES[field].map(normalizeHeader);
    const exactMatch = normalized.find((header) => aliases.includes(header.normalized));
    if (exactMatch) {
      mapping[field] = exactMatch.raw;
      return;
    }

    const partialMatch = normalized.find((header) => aliases.some((alias) => header.normalized.includes(alias)));
    if (partialMatch) {
      mapping[field] = partialMatch.raw;
    }
  });

  return mapping;
};

const readAsText = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsText(file);
  });

const readAsArrayBuffer = (file: File): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });

const buildHeaderList = (headerRow: unknown[]): string[] => {
  const headers = headerRow.map((value, index) => {
    const raw = String(value ?? "").trim();
    return raw || `column_${index + 1}`;
  });

  return headers.map((header, index) => {
    const firstIndex = headers.indexOf(header);
    return firstIndex === index ? header : `${header}_${index + 1}`;
  });
};

const rowsToRecords = (rows: unknown[][]): Record<string, unknown>[] => {
  if (!rows.length) return [];
  const headers = buildHeaderList(rows[0] ?? []);

  return rows
    .slice(1)
    .filter((row) => row.some((cell) => cell !== null && cell !== ""))
    .map((row) => {
      const record: Record<string, unknown> = {};
      headers.forEach((header, index) => {
        record[header] = row[index] ?? "";
      });
      return record;
    });
};

const parseSpreadsheetViaXlsx = async (file: File): Promise<Record<string, unknown>[]> => {
  const buffer = await readAsArrayBuffer(file);
  const xlsxLib = await import("xlsx");
  const workbook = xlsxLib.read(buffer, {
    type: "array",
    raw: false,
    cellDates: true,
  });

  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) throw new Error("No sheet found in spreadsheet.");

  const sheet = workbook.Sheets[firstSheet];
  const rows = xlsxLib.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, defval: "" });
  if (!rows.length) throw new Error("No rows found in spreadsheet.");

  return rowsToRecords(rows);
};

const parseRows = async (file: File): Promise<Record<string, unknown>[]> => {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = await readAsText(file);
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
    });

    if (parsed.errors.length > 0) {
      throw new Error(`CSV parse error: ${parsed.errors[0]?.message ?? "unknown"}`);
    }

    return parsed.data;
  }

  if (lower.endsWith(".xlsx")) {
    const rows = await readXlsxFile(file);
    if (!rows.length) throw new Error("No rows found in spreadsheet.");

    return rowsToRecords(rows as unknown as unknown[][]);
  }

  if (lower.endsWith(".xls") || lower.endsWith(".numbers")) {
    return parseSpreadsheetViaXlsx(file);
  }

  throw new Error("Unsupported file format. Please upload CSV or spreadsheet (.xlsx/.xls/.numbers).");
};

export async function parseDataset(file: File): Promise<ParsedDataset> {
  const rows = await parseRows(file);
  if (!rows.length) {
    throw new Error("The uploaded file has no rows.");
  }

  const detectedColumns = Object.keys(rows[0] ?? {});
  const mapping = inferMapping(detectedColumns);

  const assumptions: string[] = [];
  const caveats: string[] = [];

  if (!mapping.customerId) {
    assumptions.push("No customer identifier detected; generated synthetic customer IDs per row.");
    caveats.push("Customer-level grouping confidence is low because IDs were inferred.");
  }

  if (!mapping.orderId) {
    assumptions.push("No order identifier detected; used row index + customer to create order IDs.");
  }

  if (!mapping.orderDate) {
    assumptions.push("No order date detected; recency inferred using row order (newest rows assumed later). ");
    caveats.push("Recency segmentation confidence is reduced without explicit dates.");
  }

  if (!mapping.revenue) {
    assumptions.push("No revenue-like column detected; set monetary contribution to 0 and used RF-only emphasis.");
    caveats.push("Monetary overlay is limited because no revenue data was found.");
  }

  if (mapping.orderCount && !mapping.orderId) {
    assumptions.push("Detected order_count-style field and treated each row as aggregated customer activity.");
  }

  const now = new Date();
  const fallbackDateSeed = now.getTime();

  let validDates = 0;
  let validRevenue = 0;

  const records: NormalizedRecord[] = rows.map((row, index) => {
    const customerId =
      (mapping.customerId ? String(row[mapping.customerId] ?? "").trim() : "") || `customer_${index + 1}`;

    const orderId =
      (mapping.orderId ? String(row[mapping.orderId] ?? "").trim() : "") || `${customerId}_order_${index + 1}`;

    const parsedDate = mapping.orderDate ? parseDateValue(row[mapping.orderDate]) : null;
    const orderDate =
      parsedDate ??
      (mapping.orderDate
        ? null
        : new Date(fallbackDateSeed - (rows.length - index) * 12 * 60 * 60 * 1000));

    if (orderDate) validDates += 1;

    const revenue = mapping.revenue ? parseNumber(row[mapping.revenue]) : 0;
    if (revenue > 0) validRevenue += 1;

    const orderCountContribution = mapping.orderCount ? parsePositiveInt(row[mapping.orderCount], 1) : 1;

    return {
      customerId,
      orderId,
      orderDate,
      revenue,
      orderCountContribution,
      raw: row,
    };
  });

  const validDateRate = validDates / rows.length;
  const validRevenueRate = validRevenue / rows.length;

  let confidenceScore = 96;
  if (!mapping.customerId) confidenceScore -= 24;
  if (!mapping.orderDate) confidenceScore -= 20;
  if (!mapping.revenue) confidenceScore -= 15;
  if (!mapping.orderId) confidenceScore -= 8;
  if (validDateRate < 0.7) confidenceScore -= 12;
  if (validRevenueRate < 0.5) confidenceScore -= 8;
  confidenceScore = Math.max(35, Math.min(99, confidenceScore));

  const quality: DataQuality = {
    confidenceScore,
    assumptions,
    caveats,
    recommendations: [
      "Best results usually come with customer_id, order_id, order_date, and revenue/amount columns.",
      "If your file is aggregated (one row per customer), include order_count when possible.",
    ],
    detectedColumns,
    mapping,
    rowCount: rows.length,
    validDateRate,
    validRevenueRate,
  };

  return { records, quality };
}
