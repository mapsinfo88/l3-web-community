export interface CsvColumn {
  readonly key: string;
  readonly label: string;
}
export type CsvRow = Readonly<
  Record<string, string | number | null | undefined>
>;
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
export function buildCsv(
  columns: readonly CsvColumn[],
  rows: readonly CsvRow[]
): string {
  const header = columns.map(col => csvCell(col.label)).join(",");
  const body = rows.map(row =>
    columns.map(col => csvCell(row[col.key] ?? "")).join(",")
  );
  return `\uFEFF${[header, ...body].join("\r\n")}`;
}
export function csvBlob(csv: string): Blob {
  return new Blob([csv], { type: "text/csv;charset=utf-8" });
}
export function stampOf(at: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return (
    `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}` +
    `${pad(at.getHours())}${pad(at.getMinutes())}`
  );
}
export function csvFileName(base: string, at: Date = new Date()): string {
  return `${base}-${stampOf(at)}.csv`;
}
