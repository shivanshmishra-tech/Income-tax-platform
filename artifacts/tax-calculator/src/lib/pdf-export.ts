import jsPDF from "jspdf";
import type { TaxResult, TaxInput } from "@workspace/api-client-react";

function inr(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}

const SAFFRON = [255, 127, 0] as const;
const GREEN   = [19, 112, 56]  as const;
const DARK    = [30, 36, 48]   as const;
const MUTED   = [100, 108, 120] as const;
const LIGHT   = [248, 247, 243] as const;
const WHITE   = [255, 255, 255] as const;
const BORDER  = [220, 215, 205] as const;

function setColor(doc: jsPDF, rgb: readonly [number, number, number], which: "fill" | "text" | "draw") {
  const [r, g, b] = rgb;
  if (which === "fill") doc.setFillColor(r, g, b);
  else if (which === "text") doc.setTextColor(r, g, b);
  else doc.setDrawColor(r, g, b);
}

export function exportTaxReportPDF(result: TaxResult, input: TaxInput): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const MARGIN = 14;
  const COL_W = (W - MARGIN * 2) / 3;

  let y = 0;

  // ── Header bar ──────────────────────────────────────────────────────────────
  setColor(doc, SAFFRON, "fill");
  doc.rect(0, 0, W, 18, "F");
  setColor(doc, GREEN, "fill");
  doc.rect(0, 14, W, 4, "F");

  setColor(doc, WHITE, "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Shivansh Personal Income Tax Calculator 2026", MARGIN, 10);

  y = 28;

  // ── Sub-title ────────────────────────────────────────────────────────────────
  setColor(doc, MUTED, "text");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const fy = result.fiscalYear ?? "2024-25";
  const fyParts = fy.split("-");
  const ay = fyParts.length === 2 ? `${fyParts[0].slice(0, 2)}${String(parseInt(fyParts[0]) + 1)}-${String(parseInt(fyParts[1]) + 1).slice(-2)}` : fy;
  const taxpayerLabel = result.taxpayerType ? `  |  ${result.taxpayerType}` : "";
  doc.text(`FY ${fy} / AY ${ay}${taxpayerLabel}   |   Generated on ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}`, MARGIN, y);
  y += 8;

  // ── Regime recommendation banner ─────────────────────────────────────────────
  const recIsNew = result.recommendedRegime === "new";
  setColor(doc, recIsNew ? GREEN : SAFFRON, "fill");
  doc.roundedRect(MARGIN, y, W - MARGIN * 2, 12, 2, 2, "F");
  setColor(doc, WHITE, "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  const recLabel = `RECOMMENDED: ${result.recommendedRegime.toUpperCase()} REGIME`;
  const savLabel = result.savings > 0 ? `  |  Saves ${inr(result.savings)} vs other regime` : "";
  doc.text(recLabel + savLabel, MARGIN + 4, y + 7.5);
  y += 18;

  // ── Comparison Table ─────────────────────────────────────────────────────────
  setColor(doc, DARK, "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Tax Computation Summary", MARGIN, y);
  y += 5;

  const colX = [MARGIN, MARGIN + COL_W, MARGIN + COL_W * 2];
  const colW = COL_W - 2;

  // Table header
  setColor(doc, DARK, "fill");
  doc.rect(MARGIN, y, W - MARGIN * 2, 8, "F");
  setColor(doc, WHITE, "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Component", colX[0] + 2, y + 5.5);
  doc.text("Old Regime", colX[1] + colW, y + 5.5, { align: "right" });
  doc.text("New Regime", colX[2] + colW, y + 5.5, { align: "right" });
  y += 8;

  const rows: Array<{ label: string; old: number; new: number; bold?: boolean; shade?: boolean; highlight?: "old" | "new" | "both" }> = [
    { label: "Gross Income",       old: result.oldRegime.grossIncome,      new: result.newRegime.grossIncome },
    { label: "Total Deductions",   old: result.oldRegime.totalDeductions,  new: result.newRegime.totalDeductions, shade: true },
    { label: "Taxable Income",     old: result.oldRegime.taxableIncome,    new: result.newRegime.taxableIncome,   bold: true },
    { label: "Tax Before Rebate",  old: result.oldRegime.taxBeforeRebate,  new: result.newRegime.taxBeforeRebate },
    { label: "Rebate u/s 87A",     old: result.oldRegime.rebate87A,        new: result.newRegime.rebate87A,      shade: true },
    { label: "Tax After Rebate",   old: result.oldRegime.taxAfterRebate,   new: result.newRegime.taxAfterRebate },
    { label: "Surcharge",          old: result.oldRegime.surcharge,        new: result.newRegime.surcharge },
    { label: "Health & Edu. Cess", old: result.oldRegime.cess,             new: result.newRegime.cess },
    { label: "Total Tax Liability",old: result.oldRegime.totalTax,         new: result.newRegime.totalTax,
      bold: true, highlight: result.recommendedRegime === "new" ? "new" : "old" },
    { label: "Effective Tax Rate", old: parseFloat((result.oldRegime.effectiveRate * 100).toFixed(1)), new: parseFloat((result.newRegime.effectiveRate * 100).toFixed(1)), shade: true },
  ];

  const isRateRow = (label: string) => label === "Effective Tax Rate";

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowH = 7;

    // Row background
    if (row.highlight === "new") {
      setColor(doc, [220, 245, 230], "fill");
      doc.rect(MARGIN, y, W - MARGIN * 2, rowH, "F");
    } else if (row.highlight === "old") {
      setColor(doc, [255, 242, 220], "fill");
      doc.rect(MARGIN, y, W - MARGIN * 2, rowH, "F");
    } else if (i % 2 === 0) {
      setColor(doc, LIGHT, "fill");
      doc.rect(MARGIN, y, W - MARGIN * 2, rowH, "F");
    }

    // Row divider
    setColor(doc, BORDER, "draw");
    doc.setLineWidth(0.1);
    doc.line(MARGIN, y + rowH, W - MARGIN, y + rowH);

    // Text
    setColor(doc, DARK, "text");
    doc.setFont("helvetica", row.bold ? "bold" : "normal");
    doc.setFontSize(8);
    doc.text(row.label, colX[0] + 2, y + 5);

    const oldStr = isRateRow(row.label) ? `${row.old}%` : inr(row.old);
    const newStr = isRateRow(row.label) ? `${row.new}%` : inr(row.new);

    // Highlight winner cell text
    if (row.highlight === "new") {
      setColor(doc, GREEN, "text");
    } else if (row.highlight === "old") {
      setColor(doc, [180, 100, 0], "text");
    } else if (row.shade) {
      setColor(doc, GREEN, "text");
    }

    doc.setFont("helvetica", row.bold ? "bold" : "normal");
    doc.text(oldStr, colX[1] + colW, y + 5, { align: "right" });
    doc.text(newStr, colX[2] + colW, y + 5, { align: "right" });

    y += rowH;
  }
  y += 8;

  // ── Income Breakdown ─────────────────────────────────────────────────────────
  if (y > H - 60) { doc.addPage(); y = MARGIN; }

  setColor(doc, DARK, "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Income Details", MARGIN, y);
  y += 5;

  setColor(doc, DARK, "fill");
  doc.rect(MARGIN, y, W - MARGIN * 2, 7, "F");
  setColor(doc, WHITE, "text");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Income Head", MARGIN + 2, y + 5);
  doc.text("Amount", W - MARGIN - 2, y + 5, { align: "right" });
  y += 7;

  const incomeRows: Array<{ label: string; value: number }> = [
    { label: "Basic Salary",             value: input.salary?.basic ?? 0 },
    { label: "HRA Received",             value: input.salary?.hra ?? 0 },
    { label: "LTA",                      value: input.salary?.lta ?? 0 },
    { label: "Other Allowances",         value: input.salary?.otherAllowances ?? 0 },
    { label: "House Property Income",    value: (input.houseProperty?.annualRentReceived ?? 0) - (input.houseProperty?.interestOnHomeLoan ?? 0) },
    { label: "Short Term Capital Gains", value: input.capitalGains?.shortTermGains ?? 0 },
    { label: "Long Term Capital Gains",  value: input.capitalGains?.longTermGains ?? 0 },
    { label: "Business/Profession",      value: input.business?.presumptiveIncome ?? 0 },
    { label: "Interest Income",          value: input.otherSources?.interestIncome ?? 0 },
    { label: "Dividends",                value: input.otherSources?.dividends ?? 0 },
    { label: "Other Income",             value: input.otherSources?.otherIncome ?? 0 },
  ].filter(r => r.value !== 0);

  for (let i = 0; i < incomeRows.length; i++) {
    const r = incomeRows[i];
    if (i % 2 === 0) {
      setColor(doc, LIGHT, "fill");
      doc.rect(MARGIN, y, W - MARGIN * 2, 6.5, "F");
    }
    setColor(doc, DARK, "text");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(r.label, MARGIN + 2, y + 4.5);
    doc.text(inr(r.value), W - MARGIN - 2, y + 4.5, { align: "right" });
    setColor(doc, BORDER, "draw");
    doc.setLineWidth(0.1);
    doc.line(MARGIN, y + 6.5, W - MARGIN, y + 6.5);
    y += 6.5;
  }
  y += 8;

  // ── Chapter VI-A Deductions ───────────────────────────────────────────────────
  const dedRows: Array<{ label: string; value: number }> = [
    { label: "80C (ELSS / PPF / LIC)",    value: input.deductions?.sec80C ?? 0 },
    { label: "80D (Health Insurance)",    value: input.deductions?.sec80D ?? 0 },
    { label: "80CCD(1B) (NPS)",           value: input.deductions?.sec80CCD1B ?? 0 },
    { label: "80G (Donations)",           value: input.deductions?.sec80G ?? 0 },
    { label: "80E (Education Loan)",      value: input.deductions?.sec80E ?? 0 },
    { label: "80TTA / 80TTB (Savings)",   value: input.deductions?.sec80TTA ?? 0 },
  ].filter(r => r.value !== 0);

  if (dedRows.length > 0) {
    if (y > H - 50) { doc.addPage(); y = MARGIN; }

    setColor(doc, DARK, "text");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Chapter VI-A Deductions (Old Regime)", MARGIN, y);
    y += 5;

    setColor(doc, GREEN, "fill");
    doc.rect(MARGIN, y, W - MARGIN * 2, 7, "F");
    setColor(doc, WHITE, "text");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Section", MARGIN + 2, y + 5);
    doc.text("Amount Claimed", W - MARGIN - 2, y + 5, { align: "right" });
    y += 7;

    for (let i = 0; i < dedRows.length; i++) {
      const r = dedRows[i];
      if (i % 2 === 0) {
        setColor(doc, [240, 250, 244], "fill");
        doc.rect(MARGIN, y, W - MARGIN * 2, 6.5, "F");
      }
      setColor(doc, DARK, "text");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(r.label, MARGIN + 2, y + 4.5);
      setColor(doc, GREEN, "text");
      doc.text(inr(r.value), W - MARGIN - 2, y + 4.5, { align: "right" });
      setColor(doc, BORDER, "draw");
      doc.setLineWidth(0.1);
      doc.line(MARGIN, y + 6.5, W - MARGIN, y + 6.5);
      y += 6.5;
    }
  }

  // ── Footer ───────────────────────────────────────────────────────────────────
  const footerY = H - 8;
  setColor(doc, MUTED, "text");
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.text("Copyright © By Shivansh Mishra  |  This report is for personal reference only. Please consult a tax professional for filing.", MARGIN, footerY);

  // Page numbers
  const pageCount = doc.getNumberOfPages();
  for (let pg = 1; pg <= pageCount; pg++) {
    doc.setPage(pg);
    setColor(doc, MUTED, "text");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`Page ${pg} of ${pageCount}`, W - MARGIN, footerY, { align: "right" });
  }

  doc.save(`Tax_Report_FY${result.fiscalYear ?? "2024-25"}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
