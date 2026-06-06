import type {
  TaxInput,
  TaxResult,
  RegimeTaxBreakdown,
  TaxRules,
  TaxHealthScore,
  SlabBreakdownItem,
} from "@workspace/api-zod";

// ─── Slab Engine ─────────────────────────────────────────────────────────────
function computeSlabTax(
  taxableIncome: number,
  slabs: Array<{ from: number; to: number | null; rate: number; description?: string }>
): { total: number; breakdown: SlabBreakdownItem[] } {
  const breakdown: SlabBreakdownItem[] = [];
  let total = 0;
  for (const slab of slabs) {
    if (taxableIncome <= slab.from) break;
    const slabAmount = Math.min(taxableIncome, slab.to ?? Infinity) - slab.from;
    const tax = slabAmount * slab.rate;
    total += tax;
    if (slab.rate > 0 || slabAmount > 0) {
      breakdown.push({
        description: slab.description ?? `@ ${(slab.rate * 100).toFixed(0)}%`,
        taxableAmount: slabAmount,
        rate: slab.rate,
        tax,
      });
    }
  }
  return { total, breakdown };
}

// ─── Marginal Relief ──────────────────────────────────────────────────────────
// When income marginally exceeds a surcharge threshold, the extra tax (including surcharge)
// should not exceed the extra income over the threshold.
function computeMarginalRelief(
  taxAfterRebate: number,
  surcharge: number,
  income: number,
  surchargeRates: TaxRules["surchargeRates"]
): number {
  let relief = 0;
  for (const band of surchargeRates) {
    if (band.rate === 0) continue;
    const threshold = band.from;
    if (income <= threshold) break;
    // Calculate tax if income were exactly at threshold
    // Marginal relief: surcharge shouldn't make extra tax > extra income
    const excess = income - threshold;
    if (surcharge > excess) {
      const potentialRelief = surcharge - excess;
      if (potentialRelief > relief) relief = potentialRelief;
    }
    break; // Only apply to the first surcharge band crossed
  }
  return Math.max(0, Math.min(relief, surcharge));
}

// ─── Surcharge Computation ────────────────────────────────────────────────────
function computeSurcharge(
  taxAfterRebate: number,
  totalIncome: number,
  rules: TaxRules,
  isNewRegime: boolean
): { surcharge: number; marginalRelief: number } {
  const rates = rules.surchargeRates;
  let surchargeRate = 0;
  for (let i = rates.length - 1; i >= 0; i--) {
    const band = rates[i];
    const to = band.to ?? Infinity;
    if (totalIncome > band.from && totalIncome <= to) {
      surchargeRate = band.rate;
      break;
    }
  }
  if (isNewRegime && surchargeRate > 0.25) surchargeRate = 0.25;

  const rawSurcharge = taxAfterRebate * surchargeRate;
  const marginalRelief = surchargeRate > 0
    ? computeMarginalRelief(taxAfterRebate, rawSurcharge, totalIncome, rates)
    : 0;

  return { surcharge: rawSurcharge - marginalRelief, marginalRelief };
}

// ─── HRA Exemption ────────────────────────────────────────────────────────────
function computeHRAExemption(
  basic: number,
  hraReceived: number,
  rentPaid: number,
  isMetro: boolean,
  hraRules: { metroSalaryPercent: number; nonMetroSalaryPercent: number }
): number {
  if (!hraReceived || !rentPaid) return 0;
  const excess = rentPaid - basic * 0.1;
  if (excess <= 0) return 0;
  const pct = isMetro ? hraRules.metroSalaryPercent : hraRules.nonMetroSalaryPercent;
  return Math.max(0, Math.min(hraReceived, basic * pct, excess));
}

// ─── Pick Slabs based on taxpayer + age ──────────────────────────────────────
function pickSlabs(
  regime: TaxRules["oldRegime"],
  taxpayerType: TaxInput["taxpayerType"],
  ageCategory: TaxInput["ageCategory"],
  isOld: boolean
) {
  if (!isOld) return regime.slabs;
  if (taxpayerType === "Individual" || taxpayerType === "HUF") {
    if (ageCategory === "SuperSenior" && regime.superSeniorSlabs?.length) return regime.superSeniorSlabs;
    if (ageCategory === "SeniorCitizen" && regime.seniorSlabs?.length) return regime.seniorSlabs;
  }
  return regime.slabs;
}

// ─── Flat-rate computation (Firm/LLP/BodyCorporate) ──────────────────────────
function computeFlatRateTax(
  grossIncome: number,
  rate: number,
  surchargeRate: number,
  cessRate: number
): RegimeTaxBreakdown {
  const taxBeforeRebate = grossIncome * rate;
  const surcharge = grossIncome > 10000000 ? taxBeforeRebate * surchargeRate : 0;
  const taxAfterRebate = taxBeforeRebate;
  const cess = (taxAfterRebate + surcharge) * cessRate;
  const totalTax = taxAfterRebate + surcharge + cess;
  return {
    grossIncome,
    totalDeductions: 0,
    taxableIncome: grossIncome,
    taxBeforeRebate,
    rebate87A: 0,
    taxAfterRebate,
    surcharge,
    marginalRelief: 0,
    cess,
    totalTax,
    effectiveRate: grossIncome > 0 ? totalTax / grossIncome : 0,
    slabBreakdown: [{ description: `Flat ${(rate * 100).toFixed(0)}% on total income`, taxableAmount: grossIncome, rate, tax: taxBeforeRebate }],
  };
}

// ─── Individual/HUF Regime Computation ───────────────────────────────────────
function computeRegimeTax(
  taxableIncome: number,
  grossIncome: number,
  totalDeductions: number,
  regime: TaxRules["oldRegime"],
  rules: TaxRules,
  taxpayerType: TaxInput["taxpayerType"],
  ageCategory: TaxInput["ageCategory"],
  isNewRegime: boolean
): RegimeTaxBreakdown {
  const slabs = pickSlabs(regime, taxpayerType, ageCategory, !isNewRegime);
  const finalTaxable = Math.max(0, taxableIncome);
  const { total: taxBeforeRebate, breakdown: slabBreakdown } = computeSlabTax(finalTaxable, slabs);

  const rebate87A =
    finalTaxable <= regime.rebate87ALimit
      ? Math.min(taxBeforeRebate, regime.rebate87AAmount)
      : 0;

  const taxAfterRebate = Math.max(0, taxBeforeRebate - rebate87A);
  const { surcharge, marginalRelief } = computeSurcharge(taxAfterRebate, finalTaxable, rules, isNewRegime);
  const cess = (taxAfterRebate + surcharge) * rules.cessRate;
  const totalTax = taxAfterRebate + surcharge + cess;
  const effectiveRate = grossIncome > 0 ? totalTax / grossIncome : 0;

  return {
    grossIncome,
    totalDeductions,
    taxableIncome: finalTaxable,
    taxBeforeRebate,
    rebate87A,
    taxAfterRebate,
    surcharge,
    marginalRelief,
    cess,
    totalTax,
    effectiveRate,
    slabBreakdown,
  };
}

// ─── Health Score ─────────────────────────────────────────────────────────────
function computeHealthScore(
  input: TaxInput,
  result: { oldTotal: number; newTotal: number; recommendedRegime: "old" | "new" },
  rules: TaxRules
): TaxHealthScore {
  const ded = input.deductions ?? {};
  const sal = input.salary ?? {};

  const limit80C = rules.deductions["80C"]?.limit ?? 150000;
  const sec80C = ded.sec80C ?? 0;
  const sec80CCD1B = ded.sec80CCD1B ?? 0;
  const sec80D = ded.sec80D ?? 0;
  const sec80TTA = ded.sec80TTA ?? 0;
  const sec80TTB = ded.sec80TTB ?? 0;

  const sec80CUtilization = Math.min(1, sec80C / limit80C);
  const npsUsed = sec80CCD1B > 0;
  const healthInsurance = sec80D > 0;
  const hraReceived = sal.hra ?? 0;
  const rentPaid = sal.rentPaid ?? 0;
  const hraOptimized = hraReceived > 0 ? rentPaid > 0 : true;
  const savingsInterestUsed = (sec80TTA > 0 || sec80TTB > 0);

  // Scoring
  let score = 0;
  score += sec80CUtilization * 25;                // 80C: 25 pts
  score += npsUsed ? 15 : 0;                       // NPS: 15 pts
  score += healthInsurance ? 15 : 0;               // 80D: 15 pts
  score += hraOptimized ? 10 : 0;                  // HRA: 10 pts
  score += savingsInterestUsed ? 5 : 0;            // 80TTA/TTB: 5 pts
  // Optimal regime: 15 pts (are they already using the better regime?)
  // We always recommend the better one, so give full points
  score += 15;
  // Tax-free income utilization: 15 pts
  const anyBasicIncome = (input.salary?.basic ?? 0) > 0 ||
    (input.business?.presumptiveIncome ?? 0) > 0;
  if (anyBasicIncome) score += 15;

  const finalScore = Math.min(100, Math.round(score));

  let grade: TaxHealthScore["grade"];
  if (finalScore >= 80) grade = "Excellent";
  else if (finalScore >= 60) grade = "Good";
  else if (finalScore >= 40) grade = "Average";
  else grade = "NeedsAttention";

  const tips: string[] = [];
  if (sec80CUtilization < 1) {
    tips.push(`Invest ₹${(limit80C - sec80C).toLocaleString("en-IN")} more in 80C (ELSS/PPF/LIC) to maximize the limit.`);
  }
  if (!npsUsed) tips.push("Invest up to ₹50,000 in NPS (Sec 80CCD(1B)) for extra deduction beyond 80C.");
  if (!healthInsurance) tips.push("Buy health insurance – claim 80D deduction up to ₹25,000 (₹50,000 for seniors).");
  if (!hraOptimized) tips.push("You receive HRA but haven't entered Rent Paid – enter rent to claim HRA exemption.");
  if (!savingsInterestUsed && (input.otherSources?.interestIncome ?? 0) > 0) {
    tips.push("Claim 80TTA/80TTB deduction on your savings/FD interest income.");
  }
  if (result.recommendedRegime === "new" && result.newTotal < result.oldTotal) {
    tips.push(`Switch to New Regime to save ₹${Math.round(result.oldTotal - result.newTotal).toLocaleString("en-IN")}.`);
  } else if (result.recommendedRegime === "old") {
    tips.push(`Old Regime saves ₹${Math.round(result.newTotal - result.oldTotal).toLocaleString("en-IN")} due to your deductions.`);
  }

  return {
    score: finalScore,
    grade,
    factors: { sec80CUtilization, npsUsed, healthInsurance, optimalRegime: true, hraOptimized },
    tips,
  };
}

// ─── Main Export ─────────────────────────────────────────────────────────────
export function calculateTax(input: TaxInput, rules: TaxRules): TaxResult {
  const taxpayerType = input.taxpayerType ?? "Individual";
  const ageCategory = input.ageCategory ?? "BelowSixty";
  const fiscalYear = rules.fiscalYear;

  const sal = input.salary ?? {};
  const hp = input.houseProperty ?? {};
  const cg = input.capitalGains ?? {};
  const biz = input.business ?? {};
  const others = input.otherSources ?? {};
  const ded = input.deductions ?? {};

  // Salary
  const basic = sal.basic ?? 0;
  const hraReceived = sal.hra ?? 0;
  const lta = sal.lta ?? 0;
  const otherAllowances = sal.otherAllowances ?? 0;
  const rentPaid = sal.rentPaid ?? 0;
  const isMetro = sal.isMetro ?? false;
  const grossSalary = basic + hraReceived + lta + otherAllowances;

  const hraRulesFallback = {
    metroSalaryPercent: rules.hraExemption?.metroSalaryPercent ?? 0.5,
    nonMetroSalaryPercent: rules.hraExemption?.nonMetroSalaryPercent ?? 0.4,
  };
  const hraExemptionAmount = computeHRAExemption(basic, hraReceived, rentPaid, isMetro, hraRulesFallback);

  // House Property
  const hpNet = (() => {
    const rent = hp.annualRentReceived ?? 0;
    const interest = hp.interestOnHomeLoan ?? 0;
    if (hp.isLetOut) {
      return rent - rent * 0.30 - Math.min(interest, 200000);
    }
    return -Math.min(interest, rules.deductions.homeLoanInterestSelfOccupied?.limit ?? 200000);
  })();

  // Capital Gains – STCG added to income, LTCG above ₹1L exemption
  const stcg = cg.shortTermGains ?? 0;
  const ltcgExempt = cg.ltcgExemptLimit ?? 100000;
  const ltcg = Math.max(0, (cg.longTermGains ?? 0) - ltcgExempt);

  const bizIncome = Math.max(
    biz.presumptiveIncome ?? 0,
    biz.actualProfitLoss ?? 0
  );

  const otherTotal =
    (others.interestIncome ?? 0) + (others.dividends ?? 0) + (others.otherIncome ?? 0);

  const totalGrossIncome =
    grossSalary - hraExemptionAmount + hpNet + stcg + ltcg + bizIncome + otherTotal;

  // ── Flat-rate entities ──
  if (taxpayerType === "Firm" || taxpayerType === "LLP") {
    const flatRules = rules.firmLLPRate ?? { rate: 0.30, surchargeRate: 0.12, description: "30% flat" };
    const taxResult = computeFlatRateTax(
      Math.max(0, totalGrossIncome),
      flatRules.rate,
      flatRules.surchargeRate,
      rules.cessRate
    );
    const healthScore = computeHealthScore(input, { oldTotal: taxResult.totalTax, newTotal: taxResult.totalTax, recommendedRegime: "new" }, rules);
    return {
      fiscalYear,
      taxpayerType,
      oldRegime: taxResult,
      newRegime: taxResult,
      recommendedRegime: "new",
      savings: 0,
      healthScore,
      marginalReliefApplied: false,
      hraExemptionAmount,
    };
  }

  if (taxpayerType === "BodyCorporate") {
    const idx = Math.min(input.bodyCorporateRateIndex ?? 0, (rules.bodyCorporateRates?.length ?? 1) - 1);
    const rateInfo = rules.bodyCorporateRates?.[idx] ?? { rate: 0.22, surchargeRate: 0.10, label: "22%" };
    const taxResult = computeFlatRateTax(
      Math.max(0, totalGrossIncome),
      rateInfo.rate,
      rateInfo.surchargeRate,
      rules.cessRate
    );
    const healthScore = computeHealthScore(input, { oldTotal: taxResult.totalTax, newTotal: taxResult.totalTax, recommendedRegime: "new" }, rules);
    return {
      fiscalYear,
      taxpayerType,
      oldRegime: taxResult,
      newRegime: taxResult,
      recommendedRegime: "new",
      savings: 0,
      healthScore,
      marginalReliefApplied: false,
      hraExemptionAmount,
    };
  }

  // ── Individual / HUF ──
  const cap80C = Math.min(ded.sec80C ?? 0, rules.deductions["80C"]?.limit ?? 150000);
  const is80DSenior = ageCategory === "SeniorCitizen" || ageCategory === "SuperSenior";
  const cap80D = Math.min(ded.sec80D ?? 0, is80DSenior ? (rules.deductions["80D"]?.limitSeniorCitizen ?? 50000) : (rules.deductions["80D"]?.limit ?? 25000));
  const cap80CCD1B = Math.min(ded.sec80CCD1B ?? 0, rules.deductions["80CCD1B"]?.limit ?? 50000);
  const cap80TTA = Math.min(ded.sec80TTA ?? 0, rules.deductions["80TTA"]?.limit ?? 10000);
  const cap80TTB = Math.min(ded.sec80TTB ?? 0, rules.deductions["80TTB"]?.limit ?? 50000);
  const cap80EEA = Math.min(ded.sec80EEA ?? 0, rules.deductions["80EEA"]?.limit ?? 150000);
  const cap80GG = Math.min(ded.sec80GG ?? 0, rules.deductions["80GG"]?.limit ?? 60000);
  const cap80G = ded.sec80G ?? 0;
  const cap80E = ded.sec80E ?? 0;

  const totalDeductionsOld =
    rules.oldRegime.standardDeduction +
    cap80C + cap80D + cap80CCD1B + cap80TTA + cap80TTB +
    cap80EEA + cap80GG + cap80G + cap80E;

  const taxableOld = Math.max(0, totalGrossIncome - totalDeductionsOld);
  const totalDeductionsNew = rules.newRegime.standardDeduction;
  const taxableNew = Math.max(0, totalGrossIncome - totalDeductionsNew);

  const oldResult = computeRegimeTax(
    taxableOld, totalGrossIncome, totalDeductionsOld,
    rules.oldRegime, rules, taxpayerType, ageCategory, false
  );
  const newResult = computeRegimeTax(
    taxableNew, totalGrossIncome, totalDeductionsNew,
    rules.newRegime, rules, taxpayerType, ageCategory, true
  );

  const recommendedRegime: "old" | "new" = newResult.totalTax <= oldResult.totalTax ? "new" : "old";
  const savings = Math.abs(oldResult.totalTax - newResult.totalTax);
  const marginalReliefApplied = oldResult.marginalRelief > 0 || newResult.marginalRelief > 0;

  const healthScore = computeHealthScore(input, {
    oldTotal: oldResult.totalTax,
    newTotal: newResult.totalTax,
    recommendedRegime,
  }, rules);

  return {
    fiscalYear,
    taxpayerType,
    oldRegime: oldResult,
    newRegime: newResult,
    recommendedRegime,
    savings,
    healthScore,
    marginalReliefApplied,
    hraExemptionAmount,
  };
}
