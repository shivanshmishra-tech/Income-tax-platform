import type { TaxInput, TaxResult, RegimeTaxBreakdown, TaxRules } from "@workspace/api-zod";

function computeSlabTax(
  taxableIncome: number,
  slabs: Array<{ from: number; to: number | null; rate: number; description?: string }>
): { total: number; breakdown: Array<{ description: string; taxableAmount: number; rate: number; tax: number }> } {
  const breakdown: Array<{ description: string; taxableAmount: number; rate: number; tax: number }> = [];
  let total = 0;

  for (const slab of slabs) {
    const from = slab.from;
    const to = slab.to ?? Infinity;
    if (taxableIncome <= from) break;

    const slabAmount = Math.min(taxableIncome, to) - from;
    const tax = slabAmount * slab.rate;
    total += tax;

    breakdown.push({
      description: slab.description ?? `${from} – ${to === Infinity ? "above" : to} @ ${(slab.rate * 100).toFixed(0)}%`,
      taxableAmount: slabAmount,
      rate: slab.rate,
      tax,
    });
  }

  return { total, breakdown };
}

function computeSurcharge(tax: number, totalIncome: number, rules: TaxRules, isNewRegime: boolean): number {
  const rates = rules.surchargeRates;
  let surchargeRate = 0;
  for (const band of rates) {
    const to = band.to ?? Infinity;
    if (totalIncome > band.from && totalIncome <= to) {
      surchargeRate = band.rate;
      break;
    }
    if (!band.to) {
      surchargeRate = band.rate;
    }
  }
  if (isNewRegime && surchargeRate > 0.25) {
    surchargeRate = 0.25;
  }
  return tax * surchargeRate;
}

function computeHRAExemption(
  basic: number,
  hraReceived: number,
  rentPaid: number,
  isMetro: boolean,
  hraRules: { metroSalaryPercent: number; nonMetroSalaryPercent: number }
): number {
  if (!hraReceived || !rentPaid || rentPaid <= basic * 0.1) return 0;
  const salaryPercent = isMetro ? hraRules.metroSalaryPercent : hraRules.nonMetroSalaryPercent;
  const cap1 = hraReceived;
  const cap2 = basic * salaryPercent;
  const cap3 = rentPaid - basic * 0.1;
  return Math.max(0, Math.min(cap1, cap2, cap3));
}

function computeRegimeTax(
  taxableIncome: number,
  grossIncome: number,
  totalDeductions: number,
  regime: TaxRules["oldRegime"],
  rules: TaxRules,
  isNewRegime: boolean
): RegimeTaxBreakdown {
  const finalTaxable = Math.max(0, taxableIncome);
  const { total: taxBeforeRebate, breakdown: slabBreakdown } = computeSlabTax(finalTaxable, regime.slabs);

  const rebate87A =
    finalTaxable <= regime.rebate87ALimit
      ? Math.min(taxBeforeRebate, regime.rebate87AAmount)
      : 0;

  const taxAfterRebate = Math.max(0, taxBeforeRebate - rebate87A);
  const surcharge = computeSurcharge(taxAfterRebate, finalTaxable, rules, isNewRegime);
  const cess = (taxAfterRebate + surcharge) * rules.cessRate;
  const totalTax = taxAfterRebate + surcharge + cess;
  const effectiveRate = grossIncome > 0 ? (totalTax / grossIncome) * 100 : 0;

  return {
    grossIncome,
    totalDeductions,
    taxableIncome: finalTaxable,
    taxBeforeRebate,
    rebate87A,
    taxAfterRebate,
    surcharge,
    cess,
    totalTax,
    effectiveRate,
    slabBreakdown,
  };
}

export function calculateTax(input: TaxInput, rules: TaxRules): TaxResult {
  const salary = input.salary ?? {};
  const hp = input.houseProperty ?? {};
  const cg = input.capitalGains ?? {};
  const biz = input.business ?? {};
  const others = input.otherSources ?? {};
  const ded = input.deductions ?? {};

  const basic = salary.basic ?? 0;
  const hraReceived = salary.hra ?? 0;
  const lta = salary.lta ?? 0;
  const otherAllowances = salary.otherAllowances ?? 0;
  const isMetro = salary.isMetro ?? false;
  const rentPaid = salary.rentPaid ?? 0;

  const grossSalary = basic + hraReceived + lta + otherAllowances;

  const hraRulesFallback = {
    metroSalaryPercent: rules.hraExemption?.metroSalaryPercent ?? 0.5,
    nonMetroSalaryPercent: rules.hraExemption?.nonMetroSalaryPercent ?? 0.4,
  };
  const hraExemption = computeHRAExemption(basic, hraReceived, rentPaid, isMetro, hraRulesFallback);

  const netHra = Math.max(0, hraReceived - hraExemption);
  const netSalaryBeforeStd = basic + netHra + lta + otherAllowances;

  const hpIncome = (() => {
    const rentReceived = hp.annualRentReceived ?? 0;
    const homeLoanInterest = hp.interestOnHomeLoan ?? 0;
    if (hp.isLetOut) {
      const stdDeductionHp = rentReceived * 0.30;
      return rentReceived - stdDeductionHp - Math.min(homeLoanInterest, 200000);
    } else {
      return -Math.min(homeLoanInterest, rules.deductions.homeLoanInterestSelfOccupied?.limit ?? 200000);
    }
  })();

  const stcg = cg.shortTermGains ?? 0;
  const ltcg = cg.longTermGains ?? 0;
  const bizIncome = biz.presumptiveIncome ?? 0;
  const interestIncome = others.interestIncome ?? 0;
  const dividends = others.dividends ?? 0;
  const otherIncome = others.otherIncome ?? 0;

  const totalGrossIncome =
    grossSalary + hpIncome + stcg + ltcg + bizIncome + interestIncome + dividends + otherIncome;

  const cap80C = Math.min(ded.sec80C ?? 0, rules.deductions["80C"].limit);
  const cap80D = Math.min(ded.sec80D ?? 0, rules.deductions["80D"].limit);
  const cap80CCD1B = Math.min(ded.sec80CCD1B ?? 0, rules.deductions["80CCD1B"].limit);
  const cap80TTA = Math.min(ded.sec80TTA ?? 0, rules.deductions["80TTA"].limit);
  const cap80G = ded.sec80G ?? 0;
  const cap80E = ded.sec80E ?? 0;
  const cap80TTB = Math.min(ded.sec80TTB ?? 0, rules.deductions["80TTB"].limit);

  const totalDeductionsOld =
    rules.oldRegime.standardDeduction +
    cap80C +
    cap80D +
    cap80CCD1B +
    cap80TTA +
    cap80G +
    cap80E +
    cap80TTB;

  const taxableOld = Math.max(0, totalGrossIncome - totalDeductionsOld);

  const totalDeductionsNew = rules.newRegime.standardDeduction;
  const taxableNew = Math.max(0, totalGrossIncome - totalDeductionsNew);

  const oldResult = computeRegimeTax(
    taxableOld,
    totalGrossIncome,
    totalDeductionsOld,
    rules.oldRegime,
    rules,
    false
  );

  const newResult = computeRegimeTax(
    taxableNew,
    totalGrossIncome,
    totalDeductionsNew,
    rules.newRegime,
    rules,
    true
  );

  const recommendedRegime: "old" | "new" = newResult.totalTax <= oldResult.totalTax ? "new" : "old";
  const savings = Math.abs(oldResult.totalTax - newResult.totalTax);

  return {
    oldRegime: oldResult,
    newRegime: newResult,
    recommendedRegime,
    savings,
  };
}
