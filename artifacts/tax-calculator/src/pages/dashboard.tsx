import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useGetAvailableFiscalYears, useGetTaxRules, useCalculateTax, TaxInput, TaxResult, TaxpayerType, AgeCategory } from "@workspace/api-client-react";
import { KnowledgeCenterModal } from "@/components/knowledge-modal";
import { ImportModal } from "@/components/import-modal";
import { AppNav } from "@/components/app-nav";
import { ConfigBar } from "@/components/config-bar";
import { RegimeComparisonTable } from "@/components/regime-comparison-table";
import { HealthScoreRing } from "@/components/health-score-ring";
import { AmendmentAnalyzer } from "@/components/amendment-analyzer";
import { exportTaxReportPDF } from "@/lib/pdf-export";
import { exportTaxReportExcel } from "@/lib/excel-export";
import { formatINR } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertCircle, Download, FileSpreadsheet, Loader2, BookOpen, Calculator, Info, ShieldCheck, ChevronRight, TrendingDown, TrendingUp, Upload } from "lucide-react";

const defaultTaxInput: TaxInput = {
  taxpayerType: "Individual",
  ageCategory: "BelowSixty",
  fiscalYear: "2024-25",
  salary: { basic: 0, hra: 0, lta: 0, otherAllowances: 0, rentPaid: 0, isMetro: false },
  houseProperty: { annualRentReceived: 0, interestOnHomeLoan: 0, isLetOut: false },
  capitalGains: { shortTermGains: 0, longTermGains: 0, ltcgExemptLimit: 100000 },
  business: { presumptiveIncome: 0, actualProfitLoss: 0 },
  otherSources: { interestIncome: 0, dividends: 0, otherIncome: 0 },
  deductions: { sec80C: 0, sec80D: 0, sec80CCD1B: 0, sec80G: 0, sec80E: 0, sec80TTA: 0, sec80TTB: 0, sec80EEA: 0, sec80GG: 0 }
};

export default function Dashboard() {
  const [taxInput, setTaxInput] = useState<TaxInput>(defaultTaxInput);
  const [taxResult, setTaxResult] = useState<TaxResult | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [activeMobileTab, setActiveMobileTab] = useState("income");

  const { data: availableYears } = useGetAvailableFiscalYears();
  const { data: taxRules } = useGetTaxRules(
    { year: taxInput.fiscalYear }, 
    { query: { enabled: !!taxInput.fiscalYear, queryKey: ["taxRules", taxInput.fiscalYear] } }
  );
  
  const calculateTax = useCalculateTax();
  const mutateFnRef = useRef(calculateTax.mutate);
  mutateFnRef.current = calculateTax.mutate;
  const calcTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Set default year when loaded
  useEffect(() => {
    if (availableYears?.latest && taxInput.fiscalYear === "2024-25") {
      setTaxInput(prev => ({ ...prev, fiscalYear: availableYears.latest }));
    }
  }, [availableYears]);

  // Debounced API calculation
  useEffect(() => {
    if (calcTimeoutRef.current) clearTimeout(calcTimeoutRef.current);
    calcTimeoutRef.current = setTimeout(() => {
      mutateFnRef.current({ data: taxInput }, {
        onSuccess: (res) => setTaxResult(res)
      });
    }, 300);
    return () => { if (calcTimeoutRef.current) clearTimeout(calcTimeoutRef.current); };
  }, [taxInput]);

  const updateConfig = useCallback((field: string, value: any) => {
    setTaxInput(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleImportApply = useCallback((partial: Partial<TaxInput>) => {
    setTaxInput(prev => ({
      ...prev,
      salary: { ...prev.salary, ...(partial.salary ?? {}) },
      houseProperty: { ...prev.houseProperty, ...(partial.houseProperty ?? {}) },
      capitalGains: { ...prev.capitalGains, ...(partial.capitalGains ?? {}) },
      business: { ...prev.business, ...(partial.business ?? {}) },
      otherSources: { ...prev.otherSources, ...(partial.otherSources ?? {}) },
      deductions: { ...prev.deductions, ...(partial.deductions ?? {}) },
    }));
  }, []);

  const updateField = useCallback((section: keyof TaxInput, field: string, value: any) => {
    setTaxInput(prev => ({
      ...prev,
      [section]: {
        ...(prev[section] as any),
        [field]: value
      }
    }));
  }, []);

  const CurrencyInput = ({ label, section, field, hint, max }: { label: string, section: keyof TaxInput, field: string, hint?: string, max?: number }) => {
    const val = (taxInput[section] as any)[field] as number;
    return (
      <div className="space-y-2">
        <Label className="flex items-center justify-between text-sm font-medium">
          <span>{label}</span>
          {(hint || max) && <span className="text-[10px] text-muted-foreground ml-2">{max ? `Max ${formatINR(max)}` : hint}</span>}
        </Label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">₹</span>
          <Input 
            className="pl-8 bg-background border-border shadow-sm h-11 text-base sm:text-sm"
            value={val || ""}
            placeholder="0"
            inputMode="numeric"
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9]/g, '');
              updateField(section, field, v ? parseInt(v, 10) : 0);
            }}
          />
        </div>
      </div>
    );
  };

  const navItems = [
    { id: "salary", label: "Salary" },
    { id: "houseProperty", label: "House Property" },
    { id: "capitalGains", label: "Capital Gains" },
    { id: "business", label: "Business/Profession" },
    { id: "otherSources", label: "Other Sources" },
  ];

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const IncomeContent = () => (
    <div className="space-y-6 pb-24 md:pb-8">
      <Card id="salary" className="scroll-mt-36 shadow-sm border-t-2 border-t-primary">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-base flex items-center gap-2">Salary Income</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5">
          <CurrencyInput section="salary" field="basic" label="Basic Salary" />
          <CurrencyInput section="salary" field="hra" label="HRA Received" />
          <CurrencyInput section="salary" field="lta" label="LTA" />
          <CurrencyInput section="salary" field="otherAllowances" label="Other Allowances" />
          <CurrencyInput section="salary" field="rentPaid" label="Rent Paid" hint="For HRA Calc" />
          <div className="flex items-center space-x-3 pt-8 sm:pt-0 sm:mt-8">
            <Switch id="metro" checked={taxInput.salary.isMetro} onCheckedChange={(v) => updateField('salary', 'isMetro', v)} />
            <Label htmlFor="metro" className="font-medium cursor-pointer">Living in Metro City?</Label>
          </div>
        </CardContent>
      </Card>

      <Card id="houseProperty" className="scroll-mt-36 shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-base">House Property</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5">
          <CurrencyInput section="houseProperty" field="annualRentReceived" label="Annual Rent Received" />
          <CurrencyInput section="houseProperty" field="interestOnHomeLoan" label="Interest on Home Loan" />
          <div className="flex items-center space-x-3 pt-8 sm:pt-0 sm:mt-8">
            <Switch id="letout" checked={taxInput.houseProperty.isLetOut} onCheckedChange={(v) => updateField('houseProperty', 'isLetOut', v)} />
            <Label htmlFor="letout" className="font-medium cursor-pointer">Is Property Let Out?</Label>
          </div>
        </CardContent>
      </Card>

      <Card id="capitalGains" className="scroll-mt-36 shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-base">Capital Gains</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5">
          <CurrencyInput section="capitalGains" field="shortTermGains" label="Short Term (STCG)" />
          <CurrencyInput section="capitalGains" field="longTermGains" label="Long Term (LTCG)" />
          <CurrencyInput section="capitalGains" field="ltcgExemptLimit" label="LTCG Exemption Limit" hint="Default ₹1L/1.25L" />
        </CardContent>
      </Card>

      <Card id="business" className="scroll-mt-36 shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-base">Business / Profession</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5">
          <CurrencyInput section="business" field="presumptiveIncome" label="Presumptive Income (44AD/ADA)" />
          <CurrencyInput section="business" field="actualProfitLoss" label="Actual Profit/Loss" />
        </CardContent>
      </Card>

      <Card id="otherSources" className="scroll-mt-36 shadow-sm">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-base">Other Sources</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5">
          <CurrencyInput section="otherSources" field="interestIncome" label="Interest Income" />
          <CurrencyInput section="otherSources" field="dividends" label="Dividends" />
          <CurrencyInput section="otherSources" field="otherIncome" label="Other Income" />
        </CardContent>
      </Card>
    </div>
  );

  const DeductionsContent = () => (
    <div className="space-y-6 pb-24 md:pb-8">
      <Card id="deductions" className="shadow-sm border-t-2 border-t-secondary">
        <CardHeader className="pb-3 border-b bg-muted/20">
          <CardTitle className="text-base">Chapter VI-A Deductions</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5">
          <CurrencyInput section="deductions" field="sec80C" label="80C (ELSS/PPF/LIC)" max={taxRules?.deductions?.sec80C?.limit || 150000} />
          <CurrencyInput section="deductions" field="sec80D" label="80D (Health Insurance)" max={taxRules?.deductions?.sec80D?.limit || 25000} />
          <CurrencyInput section="deductions" field="sec80CCD1B" label="80CCD(1B) (NPS)" max={50000} />
          <CurrencyInput section="deductions" field="sec80G" label="80G (Donations)" hint="No limit" />
          <CurrencyInput section="deductions" field="sec80E" label="80E (Ed Loan Interest)" hint="No limit" />
          <CurrencyInput section="deductions" field="sec80TTA" label="80TTA (Savings Interest)" />
          <CurrencyInput section="deductions" field="sec80TTB" label="80TTB (Senior FD)" />
          <CurrencyInput section="deductions" field="sec80EEA" label="80EEA (Affordable Housing)" />
          <CurrencyInput section="deductions" field="sec80GG" label="80GG (Rent no HRA)" />
        </CardContent>
      </Card>
    </div>
  );

  const ResultsContent = () => (
    <div className="space-y-6 pb-24 md:pb-8">
      {taxResult ? (
        <>
          {taxInput.taxpayerType === "Individual" || taxInput.taxpayerType === "HUF" ? (
            <div className="flex flex-col sm:flex-row gap-3 w-full mb-6">
              <Button onClick={() => exportTaxReportPDF(taxResult, taxInput)} className="flex-1 h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold" data-testid="btn-export-pdf">
                <Download className="w-4 h-4 mr-2" /> Export PDF Report
              </Button>
              <Button onClick={() => void exportTaxReportExcel(taxResult, taxInput)} variant="outline" className="flex-1 h-12 border-primary text-primary hover:bg-primary/5 font-semibold" data-testid="btn-export-excel">
                <FileSpreadsheet className="w-4 h-4 mr-2" /> Export Excel
              </Button>
            </div>
          ) : null}

          {taxInput.taxpayerType === "Individual" || taxInput.taxpayerType === "HUF" ? (
            <RegimeComparisonTable result={taxResult} />
          ) : (
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>Tax Computation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Gross Income</span><span className="font-medium">{formatINR(taxResult.oldRegime.grossIncome)}</span></div>
                <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Total Deductions</span><span className="font-medium">{formatINR(taxResult.oldRegime.totalDeductions)}</span></div>
                <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Taxable Income</span><span className="font-medium">{formatINR(taxResult.oldRegime.taxableIncome)}</span></div>
                <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Tax Before Surcharge</span><span className="font-medium">{formatINR(taxResult.oldRegime.taxBeforeRebate)}</span></div>
                <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Surcharge & Cess</span><span className="font-medium">{formatINR(taxResult.oldRegime.surcharge + taxResult.oldRegime.cess)}</span></div>
                <div className="flex justify-between pt-2 text-base font-bold"><span className="text-foreground">Total Tax Liability</span><span className="text-primary">{formatINR(taxResult.oldRegime.totalTax)}</span></div>
              </CardContent>
            </Card>
          )}

          {taxResult.hraExemptionAmount && taxResult.hraExemptionAmount > 0 ? (
             <Card className="shadow-sm bg-muted/10 border-dashed">
             <CardHeader className="pb-2">
               <CardTitle className="text-sm">HRA Exemption Breakdown</CardTitle>
             </CardHeader>
             <CardContent className="text-sm space-y-2">
               <div className="flex justify-between"><span>HRA Received</span> <span className="font-medium">{formatINR(taxInput.salary?.hra ?? 0)}</span></div>
               <div className="flex justify-between"><span>Rent Paid - 10% Basic</span> <span className="font-medium">{formatINR(Math.max(0, (taxInput.salary?.rentPaid ?? 0) - ((taxInput.salary?.basic ?? 0) * 0.1)))}</span></div>
               <div className="flex justify-between"><span>{taxInput.salary?.isMetro ? "50%" : "40%"} of Basic</span> <span className="font-medium">{formatINR((taxInput.salary?.basic ?? 0) * (taxInput.salary?.isMetro ? 0.5 : 0.4))}</span></div>
               <div className="flex justify-between pt-2 border-t font-semibold text-green-600 dark:text-green-500">
                 <span>Exemption Applied (Least of above)</span>
                 <span>{formatINR(taxResult.hraExemptionAmount)}</span>
               </div>
             </CardContent>
           </Card>
          ) : null}

          {/* Mobile-only tips showing in Results tab */}
          <div className="md:hidden space-y-4 pt-4">
             <h3 className="text-lg font-bold text-foreground">Tax Health & Tips</h3>
             <HealthScoreRing score={taxResult.healthScore.score} grade={taxResult.healthScore.grade} />
             <div className="bg-card border rounded-lg p-4 space-y-3">
               {taxResult.healthScore.tips.map((tip, i) => (
                 <div key={i} className="flex gap-2 items-start text-sm">
                   <ShieldCheck className="w-4 h-4 text-secondary shrink-0 mt-0.5" />
                   <p className="text-muted-foreground">{tip}</p>
                 </div>
               ))}
             </div>
          </div>
        </>
      ) : (
        <div className="flex justify-center p-12"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      )}
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background selection:bg-primary/20">
      <header className="sticky top-0 z-40 w-full border-b bg-background shadow-sm">
        <div className="w-full flex h-16 items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-sm">
              <Calculator className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-foreground hidden sm:block">Shivansh Income Tax Calculator 2026</h1>
            <h1 className="text-lg font-bold tracking-tight text-foreground sm:hidden">Tax Calc 2026</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setIsImportOpen(true)} variant="ghost" size="sm" className="font-semibold text-xs text-muted-foreground hover:text-foreground h-8 px-2">
              <Upload className="w-3.5 h-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">Import</span>
            </Button>
            <Button onClick={() => setIsModalOpen(true)} variant="outline" size="sm" className="font-semibold text-xs border-primary/30 text-primary hover:bg-primary/10">
              <BookOpen className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Knowledge Center</span>
            </Button>
          </div>
        </div>
      </header>

      <AppNav />

      <ConfigBar 
        taxpayerType={taxInput.taxpayerType!}
        ageCategory={taxInput.ageCategory!}
        fiscalYear={taxInput.fiscalYear!}
        bodyCorporateRateIndex={taxInput.bodyCorporateRateIndex}
        availableYears={availableYears}
        onUpdate={updateConfig}
      />

      <div className="flex-1 w-full max-w-[1600px] mx-auto grid grid-cols-1 md:grid-cols-12 md:gap-6 lg:gap-8 p-4 sm:p-6 lg:p-8">
        
        {/* Desktop Left Nav */}
        <aside className="hidden md:block md:col-span-3 xl:col-span-2 py-2">
          <nav className="sticky top-36 space-y-1 bg-card rounded-xl border p-2 shadow-sm">
            <h3 className="mb-3 px-3 pt-2 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">Income Sections</h3>
            {navItems.map(item => (
              <button
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                className="w-full flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-all text-muted-foreground hover:bg-muted hover:text-foreground hover:translate-x-1"
              >
                {item.label}
                <ChevronRight className="w-3 h-3 opacity-50" />
              </button>
            ))}
            <div className="my-2 border-t mx-2" />
            <button
                onClick={() => scrollToSection("deductions")}
                className="w-full flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-all text-secondary hover:bg-secondary/10 hover:translate-x-1"
              >
                Deductions (80C...)
                <ChevronRight className="w-3 h-3 opacity-50" />
            </button>
          </nav>
        </aside>

        {/* Desktop Main Content / Mobile Tabs Content */}
        <main className="md:col-span-6 xl:col-span-7">
          <div className="hidden md:block space-y-8 pb-12">
            <IncomeContent />
            <DeductionsContent />
            <ResultsContent />
            <AmendmentAnalyzer availableYears={availableYears} baseInput={taxInput} />
          </div>

          <div className="md:hidden">
            <Tabs value={activeMobileTab} onValueChange={setActiveMobileTab} className="w-full">
              <TabsContent value="income" className="mt-0 outline-none"><IncomeContent /></TabsContent>
              <TabsContent value="deductions" className="mt-0 outline-none"><DeductionsContent /></TabsContent>
              <TabsContent value="results" className="mt-0 outline-none"><ResultsContent /></TabsContent>
              <TabsContent value="more" className="mt-0 outline-none">
                <AmendmentAnalyzer availableYears={availableYears} baseInput={taxInput} />
              </TabsContent>
            </Tabs>
          </div>
        </main>

        {/* Desktop Right Sidebar */}
        <aside className="hidden md:block md:col-span-3 xl:col-span-3 py-2">
          <div className="sticky top-36 space-y-6">
            {(taxInput.taxpayerType === "Individual" || taxInput.taxpayerType === "HUF") && taxResult && (
              <Card className="border-border shadow-md overflow-hidden relative bg-card">
                <div className={`absolute top-0 left-0 w-full h-1.5 ${taxResult.recommendedRegime === 'new' ? 'bg-green-500' : 'bg-primary'}`}></div>
                <CardContent className="pt-6 pb-5">
                  <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-2">Recommendation</div>
                  <div className="flex items-baseline gap-2 mb-3">
                    <span className={`text-3xl font-black uppercase tracking-tight ${taxResult.recommendedRegime === 'new' ? 'text-green-600 dark:text-green-400' : 'text-primary'}`}>
                      {taxResult.recommendedRegime}
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">Regime</span>
                  </div>
                  {taxResult.savings > 0 && (
                    <div className="bg-green-500/10 text-green-700 dark:text-green-400 text-sm font-bold px-3 py-2 rounded-md inline-flex items-center gap-1.5">
                      <TrendingDown className="w-4 h-4" />
                      Saves {formatINR(taxResult.savings)}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {taxResult && (
              <Card className="shadow-sm border bg-card">
                <CardHeader className="pb-2 border-b bg-muted/20">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2 uppercase tracking-wide">
                    <ShieldCheck className="w-4 h-4 text-secondary" />
                    Tax Health
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-6 space-y-6">
                  <HealthScoreRing score={taxResult.healthScore.score} grade={taxResult.healthScore.grade} />
                  
                  <div className="space-y-3">
                    {taxResult.healthScore.tips.map((tip, i) => (
                      <div key={i} className="flex gap-2.5 items-start text-sm bg-muted/30 p-3 rounded-md border border-border/50">
                        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <span className="text-muted-foreground leading-relaxed">{tip}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {taxResult?.marginalReliefApplied && (
              <div className="bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-semibold px-4 py-3 rounded-md border border-amber-500/20 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Marginal Relief applied to restrict tax liability near surcharge threshold.
              </div>
            )}
          </div>
        </aside>

      </div>

      {/* Mobile Bottom Tab Bar */}
      <div className="md:hidden fixed bottom-0 left-0 w-full bg-background border-t border-border flex justify-around items-center p-2 pb-safe z-50 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
        {[
          { id: "income", label: "Income", icon: Calculator },
          { id: "deductions", label: "Deductions", icon: ShieldCheck },
          { id: "results", label: "Results", icon: FileSpreadsheet },
          { id: "more", label: "More", icon: TrendingUp },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveMobileTab(tab.id);
              window.scrollTo(0,0);
            }}
            className={`flex flex-col items-center justify-center w-full py-1 min-h-[44px] ${activeMobileTab === tab.id ? "text-primary" : "text-muted-foreground"}`}
          >
            <tab.icon className={`w-5 h-5 mb-1 ${activeMobileTab === tab.id ? "fill-primary/20" : ""}`} />
            <span className="text-[10px] font-semibold tracking-wide">{tab.label}</span>
          </button>
        ))}
      </div>

      <KnowledgeCenterModal open={isModalOpen} onOpenChange={setIsModalOpen} />
      <ImportModal open={isImportOpen} onOpenChange={setIsImportOpen} onApply={handleImportApply} />
    </div>
  );
}
