import * as XLSX from "xlsx";
import type { TaxResult, TaxInput } from "@workspace/api-client-react";

function inr(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
}
function pct(n: number): string { return `${(n * 100).toFixed(2)}%`; }

function buildHeaderRows(): XLSX.CellObject[][] {
  return [
    [{ v: "Shivansh Personal Income Tax Calculator 2026", t: "s" }],
    [{ v: `Generated on: ${new Date().toLocaleDateString("en-IN")}`, t: "s" }],
    [{ v: "", t: "s" }],
  ];
}

function applyHeaderStyle(ws: XLSX.WorkSheet, range: string) {
  const ref = XLSX.utils.decode_range(range);
  for (let r = ref.s.r; r <= ref.e.r; r++) {
    for (let c = ref.s.c; c <= ref.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (!ws[addr]) ws[addr] = { t: "s", v: "" };
    }
  }
}

export function exportTaxReportExcel(result: TaxResult, input: TaxInput): void {
  const wb = XLSX.utils.book_new();

  // ── Sheet 1: Summary ──────────────────────────────────────────────────────
  const summaryData: (string | number)[][] = [
    ["Shivansh Personal Income Tax Calculator 2026", "", ""],
    [`Report Date: ${new Date().toLocaleDateString("en-IN")}`, "", ""],
    [`Fiscal Year: ${result.fiscalYear ?? "2024-25"}`, `Taxpayer Type: ${result.taxpayerType ?? "Individual"}`, ""],
    ["", "", ""],
    ["COMPONENT", "OLD REGIME", "NEW REGIME"],
    ["Gross Income", result.oldRegime.grossIncome, result.newRegime.grossIncome],
    ["Total Deductions", result.oldRegime.totalDeductions, result.newRegime.totalDeductions],
    ["Taxable Income", result.oldRegime.taxableIncome, result.newRegime.taxableIncome],
    ["Tax Before Rebate (87A)", result.oldRegime.taxBeforeRebate, result.newRegime.taxBeforeRebate],
    ["Rebate u/s 87A", result.oldRegime.rebate87A, result.newRegime.rebate87A],
    ["Tax After Rebate", result.oldRegime.taxAfterRebate, result.newRegime.taxAfterRebate],
    ["Surcharge", result.oldRegime.surcharge, result.newRegime.surcharge],
    ["Marginal Relief", result.oldRegime.marginalRelief, result.newRegime.marginalRelief],
    ["Health & Edu. Cess (4%)", result.oldRegime.cess, result.newRegime.cess],
    ["TOTAL TAX LIABILITY", result.oldRegime.totalTax, result.newRegime.totalTax],
    ["Effective Tax Rate", `${(result.oldRegime.effectiveRate * 100).toFixed(2)}%`, `${(result.newRegime.effectiveRate * 100).toFixed(2)}%`],
    ["", "", ""],
    ["RECOMMENDED REGIME", result.recommendedRegime.toUpperCase(), ""],
    ["TAX SAVINGS", result.savings, ""],
    ["", "", ""],
    ["TAX HEALTH SCORE", result.healthScore.score, ""],
    ["HEALTH GRADE", result.healthScore.grade, ""],
    ["", "", ""],
    ["HRA Exemption Amount", result.hraExemptionAmount ?? 0, ""],
    ["Marginal Relief Applied", result.marginalReliefApplied ? "Yes" : "No", ""],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary["!cols"] = [{ wch: 38 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Tax Summary");

  // ── Sheet 2: Income Breakdown ─────────────────────────────────────────────
  const incomeData: (string | number)[][] = [
    ["Shivansh Personal Income Tax Calculator 2026", ""],
    ["INCOME BREAKDOWN", ""],
    ["", ""],
    ["HEAD OF INCOME", "AMOUNT"],
    ["A. SALARY INCOME", ""],
    ["  Basic Salary", input.salary?.basic ?? 0],
    ["  HRA Received", input.salary?.hra ?? 0],
    ["  HRA Exemption (deducted)", -(result.hraExemptionAmount ?? 0)],
    ["  LTA", input.salary?.lta ?? 0],
    ["  Other Allowances", input.salary?.otherAllowances ?? 0],
    ["  Rent Paid (for HRA calc)", input.salary?.rentPaid ?? 0],
    ["  Metro City", input.salary?.isMetro ? "Yes" : "No"],
    ["", ""],
    ["B. HOUSE PROPERTY", ""],
    ["  Annual Rent Received", input.houseProperty?.annualRentReceived ?? 0],
    ["  Interest on Home Loan", input.houseProperty?.interestOnHomeLoan ?? 0],
    ["  Let Out Property", input.houseProperty?.isLetOut ? "Yes" : "No"],
    ["", ""],
    ["C. CAPITAL GAINS", ""],
    ["  Short Term Capital Gains (STCG)", input.capitalGains?.shortTermGains ?? 0],
    ["  Long Term Capital Gains (LTCG)", input.capitalGains?.longTermGains ?? 0],
    ["", ""],
    ["D. BUSINESS / PROFESSION", ""],
    ["  Presumptive Income (44AD/ADA)", input.business?.presumptiveIncome ?? 0],
    ["  Actual Profit/Loss", input.business?.actualProfitLoss ?? 0],
    ["", ""],
    ["E. OTHER SOURCES", ""],
    ["  Interest Income (Savings/FD)", input.otherSources?.interestIncome ?? 0],
    ["  Dividends", input.otherSources?.dividends ?? 0],
    ["  Other Income", input.otherSources?.otherIncome ?? 0],
    ["", ""],
    ["GROSS TOTAL INCOME", result.oldRegime.grossIncome],
  ];
  const wsIncome = XLSX.utils.aoa_to_sheet(incomeData);
  wsIncome["!cols"] = [{ wch: 42 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsIncome, "Income Details");

  // ── Sheet 3: Deductions ───────────────────────────────────────────────────
  const dedData: (string | number)[][] = [
    ["Shivansh Personal Income Tax Calculator 2026", "", ""],
    ["CHAPTER VI-A DEDUCTIONS", "", ""],
    ["", "", ""],
    ["SECTION", "CLAIMED AMOUNT", "MAX LIMIT"],
    ["Sec 80C (ELSS/PPF/LIC/EPF)", input.deductions?.sec80C ?? 0, 150000],
    ["Sec 80D (Health Insurance)", input.deductions?.sec80D ?? 0, 25000],
    ["Sec 80CCD(1B) – NPS (additional)", input.deductions?.sec80CCD1B ?? 0, 50000],
    ["Sec 80G (Donations)", input.deductions?.sec80G ?? 0, "No Limit"],
    ["Sec 80E (Education Loan Interest)", input.deductions?.sec80E ?? 0, "No Limit"],
    ["Sec 80TTA (Savings A/C Interest)", input.deductions?.sec80TTA ?? 0, 10000],
    ["Sec 80TTB (Senior Citizen Deposits)", input.deductions?.sec80TTB ?? 0, 50000],
    ["Sec 80EEA (Affordable Housing Loan)", input.deductions?.sec80EEA ?? 0, 150000],
    ["Sec 80GG (Rent – No HRA)", input.deductions?.sec80GG ?? 0, 60000],
    ["Standard Deduction (Old Regime)", 50000, 50000],
    ["Standard Deduction (New Regime)", 75000, 75000],
    ["", "", ""],
    ["TOTAL DEDUCTIONS (OLD REGIME)", result.oldRegime.totalDeductions, ""],
    ["TOTAL DEDUCTIONS (NEW REGIME)", result.newRegime.totalDeductions, ""],
    ["", "", ""],
    ["NOTE", "Old Regime allows all Chapter VI-A deductions.", ""],
    ["NOTE", "New Regime: Only standard deduction is available.", ""],
  ];
  const wsDed = XLSX.utils.aoa_to_sheet(dedData);
  wsDed["!cols"] = [{ wch: 42 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsDed, "Deductions");

  // ── Sheet 4: Slab Breakdown ───────────────────────────────────────────────
  const slabDataOld: (string | number)[][] = [
    ["OLD REGIME – TAX SLAB BREAKDOWN", "", ""],
    ["SLAB", "TAXABLE AMOUNT", "TAX"],
    ...(result.oldRegime.slabBreakdown ?? []).map(row => [row.description, row.taxableAmount, row.tax]),
    ["", "", ""],
    ["NEW REGIME – TAX SLAB BREAKDOWN", "", ""],
    ["SLAB", "TAXABLE AMOUNT", "TAX"],
    ...(result.newRegime.slabBreakdown ?? []).map(row => [row.description, row.taxableAmount, row.tax]),
  ];
  const wsSlab = XLSX.utils.aoa_to_sheet(slabDataOld);
  wsSlab["!cols"] = [{ wch: 50 }, { wch: 20 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSlab, "Slab Breakdown");

  // ── Sheet 5: Health Score & Tips ──────────────────────────────────────────
  const healthData: (string | number | boolean)[][] = [
    ["TAX HEALTH SCORE", ""],
    ["", ""],
    ["Score (0-100)", result.healthScore.score],
    ["Grade", result.healthScore.grade],
    ["", ""],
    ["FACTORS", "STATUS"],
    ["80C Utilization", `${(result.healthScore.factors.sec80CUtilization * 100).toFixed(0)}%`],
    ["NPS (80CCD1B) Used", result.healthScore.factors.npsUsed ? "Yes" : "No"],
    ["Health Insurance (80D)", result.healthScore.factors.healthInsurance ? "Yes" : "No"],
    ["HRA Optimized", result.healthScore.factors.hraOptimized ? "Yes" : "No"],
    ["Optimal Regime Selected", result.healthScore.factors.optimalRegime ? "Yes" : "No"],
    ["", ""],
    ["PERSONALIZED TIPS", ""],
    ...(result.healthScore.tips ?? []).map((tip, i) => [`${i + 1}. ${tip}`, ""]),
  ];
  const wsHealth = XLSX.utils.aoa_to_sheet(healthData);
  wsHealth["!cols"] = [{ wch: 40 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, wsHealth, "Health Score");

  XLSX.writeFile(wb, `Tax_Report_FY${result.fiscalYear ?? "2024-25"}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
