import { useState } from "react";
import { useCalculateTax, FiscalYearList, TaxInput, TaxResult } from "@workspace/api-client-react";
import { formatINR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, TrendingUp, TrendingDown } from "lucide-react";

function getRecommendedBreakdown(data: TaxResult) {
  return data.recommendedRegime === "old" ? data.oldRegime : data.newRegime;
}

export function AmendmentAnalyzer({ availableYears, baseInput }: { availableYears: FiscalYearList | undefined, baseInput: TaxInput }) {
  const [yearA, setYearA] = useState<string>(availableYears?.years[0] || "");
  const [yearB, setYearB] = useState<string>(availableYears?.latest || "");
  
  const calcA = useCalculateTax();
  const calcB = useCalculateTax();

  const handleAnalyze = () => {
    if (!yearA || !yearB) return;
    calcA.mutate({ data: { ...baseInput, fiscalYear: yearA } });
    calcB.mutate({ data: { ...baseInput, fiscalYear: yearB } });
  };

  return (
    <Card className="shadow-sm mt-8 border-t-4 border-t-primary/50">
      <CardHeader>
        <CardTitle className="text-lg">Budget Amendment Analyzer</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1 min-w-[120px] space-y-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Base Year</label>
            <Select value={yearA} onValueChange={setYearA}>
              <SelectTrigger data-testid="select-year-a"><SelectValue placeholder="Select Year" /></SelectTrigger>
              <SelectContent>
                {availableYears?.years.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-[120px] space-y-2">
            <label className="text-xs font-semibold text-muted-foreground uppercase">Comparison Year</label>
            <Select value={yearB} onValueChange={setYearB}>
              <SelectTrigger data-testid="select-year-b"><SelectValue placeholder="Select Year" /></SelectTrigger>
              <SelectContent>
                {availableYears?.years.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleAnalyze} className="w-full sm:w-auto h-10" disabled={calcA.isPending || calcB.isPending} data-testid="btn-analyze">
            {calcA.isPending || calcB.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
            Analyze Impact
          </Button>
        </div>

        {calcA.data && calcB.data && (
          <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
            {(() => {
              const taxA = getRecommendedBreakdown(calcA.data).totalTax;
              const taxB = getRecommendedBreakdown(calcB.data).totalTax;
              const diff = taxA - taxB;
              const percent = taxA > 0 ? (diff / taxA) * 100 : 0;
              const saved = diff > 0;

              return (
                <div className="text-center p-4 rounded bg-background border shadow-sm">
                  <p className="text-sm text-muted-foreground mb-1">Budget Amendment {saved ? "saved you" : "cost you"}</p>
                  <div className={`text-3xl font-black flex items-center justify-center gap-2 ${saved ? "text-green-600" : "text-red-600"}`}>
                    {saved ? <TrendingDown className="w-6 h-6" /> : <TrendingUp className="w-6 h-6" />}
                    {formatINR(Math.abs(diff))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">{Math.abs(percent).toFixed(1)}% change in tax liability</p>
                </div>
              );
            })()}

            <div className="grid grid-cols-3 gap-2 text-sm text-center border-t pt-4">
              <div className="text-muted-foreground font-medium text-left">Metric</div>
              <div className="font-semibold">{yearA}</div>
              <div className="font-semibold">{yearB}</div>
              
              <div className="text-left text-muted-foreground py-2">Best Regime</div>
              <div className="py-2 uppercase font-medium">{calcA.data.recommendedRegime}</div>
              <div className="py-2 uppercase font-medium">{calcB.data.recommendedRegime}</div>

              <div className="text-left text-muted-foreground py-2 border-t">Taxable Income</div>
              <div className="py-2 border-t">{formatINR(getRecommendedBreakdown(calcA.data).taxableIncome)}</div>
              <div className="py-2 border-t">{formatINR(getRecommendedBreakdown(calcB.data).taxableIncome)}</div>

              <div className="text-left text-muted-foreground py-2 border-t">Final Tax</div>
              <div className="py-2 border-t font-bold">{formatINR(getRecommendedBreakdown(calcA.data).totalTax)}</div>
              <div className="py-2 border-t font-bold">{formatINR(getRecommendedBreakdown(calcB.data).totalTax)}</div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
