import { memo } from "react";
import { TaxResult } from "@workspace/api-client-react";
import { formatINR } from "@/lib/format";

interface RegimeComparisonTableProps {
  result: TaxResult;
}

export const RegimeComparisonTable = memo(({ result }: RegimeComparisonTableProps) => {
  const { oldRegime: oldR, newRegime: newR, recommendedRegime } = result;

  const HighlightCol = ({ isRecommended, children, className = "" }: { isRecommended: boolean, children: React.ReactNode, className?: string }) => (
    <td className={`px-4 py-3 text-right font-medium ${isRecommended ? "bg-green-500/10 text-green-700 dark:text-green-400" : "text-foreground"} ${className}`}>
      {children}
    </td>
  );

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card shadow-sm">
      <table className="w-full text-sm text-left">
        <thead className="bg-muted/50 text-muted-foreground uppercase text-[10px] tracking-wider font-semibold border-b border-border">
          <tr>
            <th className="px-4 py-3">Component</th>
            <th className="px-4 py-3 text-right">Old Regime</th>
            <th className="px-4 py-3 text-right">New Regime</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Gross Income</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.grossIncome)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.grossIncome)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Standard Deduction</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.totalDeductions > 0 ? 50000 : 0)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.totalDeductions > 0 ? 75000 : 0)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Total Deductions</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.totalDeductions)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.totalDeductions)}</td>
          </tr>
          <tr className="bg-muted/10 font-medium">
            <td className="px-4 py-3 text-foreground">Taxable Income</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.taxableIncome)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.taxableIncome)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Tax Before Rebate</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.taxBeforeRebate)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.taxBeforeRebate)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Rebate u/s 87A</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.rebate87A)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.rebate87A)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Tax After Rebate</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.taxAfterRebate)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.taxAfterRebate)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Surcharge</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.surcharge)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.surcharge)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Marginal Relief</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.marginalRelief)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.marginalRelief)}</td>
          </tr>
          <tr className="hover:bg-muted/30">
            <td className="px-4 py-3 text-muted-foreground">Health & Edu. Cess (4%)</td>
            <td className="px-4 py-3 text-right">{formatINR(oldR.cess)}</td>
            <td className="px-4 py-3 text-right">{formatINR(newR.cess)}</td>
          </tr>
          <tr className="text-base border-t-2 border-border/60">
            <td className="px-4 py-4 font-bold text-foreground">Total Tax Liability</td>
            <HighlightCol isRecommended={recommendedRegime === "old"}>
              {formatINR(oldR.totalTax)}
            </HighlightCol>
            <HighlightCol isRecommended={recommendedRegime === "new"}>
              {formatINR(newR.totalTax)}
            </HighlightCol>
          </tr>
          <tr className="bg-muted/5 text-xs">
            <td className="px-4 py-3 text-muted-foreground font-medium">Effective Tax Rate</td>
            <td className={`px-4 py-3 text-right ${recommendedRegime === "old" ? "text-green-600 font-bold" : "text-muted-foreground"}`}>
              {(oldR.effectiveRate * 100).toFixed(2)}%
            </td>
            <td className={`px-4 py-3 text-right ${recommendedRegime === "new" ? "text-green-600 font-bold" : "text-muted-foreground"}`}>
              {(newR.effectiveRate * 100).toFixed(2)}%
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
});

RegimeComparisonTable.displayName = "RegimeComparisonTable";
