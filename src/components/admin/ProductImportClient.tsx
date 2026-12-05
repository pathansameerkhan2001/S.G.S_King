"use client";

import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { ImportPreviewResult } from "@/lib/admin/product-excel";

import { Toggle } from "./forms";
import { Badge, Card, primaryButton, secondaryButton, TableWrap, td, th } from "./ui";

type CommitResult = {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errorReportRows: {
    rowNumber: number;
    productName: string;
    slug: string;
    sku: string;
    status: string;
    errors: string[];
  }[];
};

export function ProductImportClient() {
  const [file, setFile] = useState<File | null>(null);
  const [allowUpdates, setAllowUpdates] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [result, setResult] = useState<CommitResult | null>(null);

  const runPreview = async (selectedFile: File, updatesEnabled: boolean) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.set("file", selectedFile);
      fd.set("mode", "preview");
      fd.set("allowUpdates", String(updatesEnabled));
      const res = await fetch("/api/admin/products/import", { method: "POST", body: fd });
      const json = (await res.json()) as { preview?: ImportPreviewResult; error?: string };
      if (!res.ok || !json.preview) {
        setPreview(null);
        setError(json.error ?? "Could not parse spreadsheet.");
        return;
      }
      setPreview(json.preview);
    } catch {
      setError("Network error while parsing file.");
    } finally {
      setBusy(false);
    }
  };

  const runCommit = async () => {
    if (!file || !preview) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("mode", "commit");
      fd.set("allowUpdates", String(allowUpdates));
      const res = await fetch("/api/admin/products/import", { method: "POST", body: fd });
      const json = (await res.json()) as { result?: CommitResult; error?: string };
      if (!res.ok || !json.result) {
        setError(json.error ?? "Import failed.");
        return;
      }
      setResult(json.result);
    } catch {
      setError("Network error while importing products.");
    } finally {
      setBusy(false);
    }
  };

  const downloadErrorReport = async () => {
    if (!result?.errorReportRows.length) return;
    const res = await fetch("/api/admin/products/import/error-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows: result.errorReportRows }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sgs-king-import-errors.xlsx";
    a.click();
    URL.revokeObjectURL(url);
  };

  const actionableCount = (preview?.summary.createCount ?? 0) + (preview?.summary.updateCount ?? 0);

  return (
    <div className="max-w-6xl space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-[1.3rem] font-bold text-burgundy">1. Download template &amp; upload spreadsheet</h2>
            <p className="mt-1 font-sans text-xs text-umber">
              Supports <code className="font-mono">.xlsx</code> and <code className="font-mono">.csv</code>. Duplicate slugs and SKUs are detected automatically and never overwritten unless Update Mode is explicitly enabled.
            </p>
          </div>
          <a href="/api/admin/products/template" className={secondaryButton}>
            <Download aria-hidden="true" className="size-4" />
            Download sample template (.xlsx)
          </a>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <label className={`${primaryButton} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
            {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Upload aria-hidden="true" className="size-4" />}
            {file ? `Selected: ${file.name}` : "Choose .xlsx or .csv file"}
            <input
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              disabled={busy}
              onChange={(e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (!picked) return;
                setFile(picked);
                void runPreview(picked, allowUpdates);
              }}
              className="sr-only"
            />
          </label>

          <Toggle
            label="Update Mode: allow updating existing products matched by SKU or slug"
            checked={allowUpdates}
            onChange={(checked) => {
              setAllowUpdates(checked);
              if (file) void runPreview(file, checked);
            }}
          />
        </div>

        {error && (
          <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-[#fde8e6] px-4 py-3 font-sans text-sm font-semibold text-burgundy">
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
            {error}
          </p>
        )}
      </Card>

      {result && (
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 font-display text-[1.35rem] font-bold text-[#2f7a3d]">
                <CheckCircle2 aria-hidden="true" className="size-5" />
                Import completed
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="good">Created: {result.created}</Badge>
                <Badge tone="info">Updated: {result.updated}</Badge>
                <Badge tone="warn">Skipped: {result.skipped}</Badge>
                <Badge tone="bad">Failed: {result.failed}</Badge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {result.errorReportRows.length > 0 && (
                <button type="button" onClick={downloadErrorReport} className={secondaryButton}>
                  <FileSpreadsheet aria-hidden="true" className="size-4" />
                  Download error report (.xlsx)
                </button>
              )}
              <Link href="/admin/products" className={primaryButton}>
                View Products
              </Link>
            </div>
          </div>
        </Card>
      )}

      {preview && (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[1.3rem] font-bold text-burgundy">2. Preview &amp; confirm ({preview.totalRows} rows)</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                <Badge tone="good">New: {preview.summary.createCount}</Badge>
                <Badge tone="info">Updates: {preview.summary.updateCount}</Badge>
                <Badge tone="warn">Skipped duplicates: {preview.summary.skippedCount}</Badge>
                <Badge tone="bad">Errors: {preview.summary.errorCount}</Badge>
              </div>
            </div>
            <button
              type="button"
              disabled={busy || actionableCount === 0}
              onClick={runCommit}
              className={primaryButton}
            >
              {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <CheckCircle2 aria-hidden="true" className="size-4" />}
              Confirm import ({actionableCount} row{actionableCount === 1 ? "" : "s"})
            </button>
          </div>

          <TableWrap label="Import preview rows">
            <thead>
              <tr>
                <th scope="col" className={th}>Row</th>
                <th scope="col" className={th}>Product</th>
                <th scope="col" className={th}>Slug / SKU</th>
                <th scope="col" className={th}>Category</th>
                <th scope="col" className={th}>Price</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={th}>Changes / Errors</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.map((r) => (
                <tr key={r.rowNumber} className="hover:bg-cream/40">
                  <td className={`${td} font-mono text-xs`}>{r.rowNumber}</td>
                  <td className={td}>{r.parsed?.name ?? (r.raw.productName || "—")}</td>
                  <td className={`${td} font-mono text-xs`}>
                    <div>{r.parsed?.slug ?? (r.raw.slug || "—")}</div>
                    <div className="text-umber">{r.parsed?.sku ?? (r.raw.sku || "—")}</div>
                  </td>
                  <td className={td}>{r.parsed?.categoryId ?? (r.raw.category || "—")}</td>
                  <td className={td}>{r.parsed ? `₹${r.parsed.variants[0]?.price ?? 0}` : r.raw.sellingPrice || "—"}</td>
                  <td className={td}>
                    {r.status === "ready_create" && <Badge tone="good">Create</Badge>}
                    {r.status === "ready_update" && <Badge tone="info">Update</Badge>}
                    {r.status === "skipped_duplicate" && <Badge tone="warn">Skipped</Badge>}
                    {r.status === "error" && <Badge tone="bad">Invalid</Badge>}
                  </td>
                  <td className={`${td} text-xs`}>
                    {r.errors.length > 0 ? (
                      <ul className="list-disc pl-4 text-burgundy">
                        {r.errors.map((errMsg, idx) => (
                          <li key={idx}>{errMsg}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-umber">{r.changes.join("; ")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}
    </div>
  );
}
