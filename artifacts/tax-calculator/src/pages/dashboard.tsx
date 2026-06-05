import React, { useState, useEffect, useRef, useMemo } from "react";
import { formatINR, parseINR } from "@/lib/format";
import { useGetTaxRules, useCalculateTax } from "@workspace/api-client-react";
import { TaxInput, TaxResult } from "@workspace/api-client-react";
import { KnowledgeCenterModal } from "@/components/knowledge-modal";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Loader2, AlertCircle, Info, Calculator, Download } from "lucide-react";
import { exportTaxReportPDF } from "@/lib/pdf-export";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const defaultTaxInput: TaxInput = {
  salary: { basic: 0, hra: 0, lta: 0, otherAllowances: 0, rentPaid: 0, isMetro: false },
  houseProperty: { annualRentReceived: 0, interestOnHomeLoan: 0, isLetOut: false },
  capitalGains: { shortTermGains: 0, longTermGains: 0 },
  business: { presumptiveIncome: 0 },
  otherSources: { interestIncome: 0, dividends: 0, otherIncome: 0 },
  deductions: { sec80C: 0, sec80D: 0, sec80CCD1B: 0, sec80G: 0, sec80E: 0, sec80TTA: 0, sec80TTB: 0 }
};

export default function Dashboard() {
  const [taxInput, setTaxInput] = useState<TaxInput>(defaultTaxInput);
  const [taxResult, setTaxResult] = useState<TaxResult | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("salary");

  const { data: taxRules } = useGetTaxRules();
  const calculateTax = useCalculateTax();

  // Debounce API calls
  const calcTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutateFnRef = useRef(calculateTax.mutate);
  mutateFnRef.current = calculateTax.mutate;

  useEffect(() => {
    if (calcTimeoutRef.current) clearTimeout(calcTimeoutRef.current);
    calcTimeoutRef.current = setTimeout(() => {
      mutateFnRef.current({ data: taxInput }, {
        onSuccess: (res) => setTaxResult(res)
      });
    }, 300);
    return () => { if (calcTimeoutRef.current !== null) clearTimeout(calcTimeoutRef.current); };
  }, [taxInput]);

  const updateField = (section: keyof TaxInput, field: string, value: any) => {
    setTaxInput(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }));
  };

  const navItems = [
    { id: "salary", label: "Salary" },
    { id: "houseProperty", label: "House Property" },
    { id: "capitalGains", label: "Capital Gains" },
    { id: "business", label: "Business/Profession" },
    { id: "otherSources", label: "Other Sources" },
    { id: "deductions", label: "Deductions (Chapter VI-A)" },
  ];

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const CurrencyInput = ({ label, value, onChange, hint }: { label: string, value: number | undefined, onChange: (v: number) => void, hint?: string }) => (
    <div className="space-y-2">
      <Label className="flex items-center justify-between">
        <span>{label}</span>
        {hint && <span className="text-[10px] text-muted-foreground ml-2">{hint}</span>}
      </Label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
        <Input 
          className="pl-7"
          value={value ? value.toString() : ""}
          onChange={(e) => {
            const v = e.target.value.replace(/[^0-9]/g, '');
            onChange(v ? parseInt(v, 10) : 0);
          }}
          onBlur={(e) => {
            if (!e.target.value) onChange(0);
          }}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60 shadow-sm">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl" aria-hidden="true">🇮🇳</span>
            <h1 className="text-lg font-bold tracking-tight text-primary">Shivansh Personal Income Tax Calculator 2026</h1>
          </div>
          <Button onClick={() => setIsModalOpen(true)} variant="outline" className="font-semibold text-secondary-foreground bg-secondary hover:bg-secondary/90 border-transparent">
            $$ 🔄 Update Knowledge Center $$
          </Button>
        </div>
      </header>

      <div className="flex-1 container mx-auto grid grid-cols-1 md:grid-cols-12 gap-6 p-4">
        
        {/* Left Nav */}
        <aside className="hidden md:block md:col-span-3 lg:col-span-2 py-4">
          <nav className="sticky top-24 space-y-1">
            <h3 className="mb-4 px-2 text-sm font-semibold tracking-tight text-muted-foreground uppercase">Income Heads</h3>
            {navItems.map(item => (
              <button
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                className={`w-full flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  activeSection === item.id 
                    ? 'bg-primary/10 text-primary' 
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Center Content */}
        <main className="md:col-span-6 lg:col-span-7 py-4 space-y-8 pb-32">
          
          <Card id="salary" className="scroll-mt-24 shadow-sm border-t-4 border-t-primary/50">
            <CardHeader>
              <CardTitle>Salary Income</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput label="Basic Salary" value={taxInput.salary.basic} onChange={(v) => updateField('salary', 'basic', v)} />
              <CurrencyInput label="HRA Received" value={taxInput.salary.hra} onChange={(v) => updateField('salary', 'hra', v)} />
              <CurrencyInput label="LTA" value={taxInput.salary.lta} onChange={(v) => updateField('salary', 'lta', v)} />
              <CurrencyInput label="Other Allowances" value={taxInput.salary.otherAllowances} onChange={(v) => updateField('salary', 'otherAllowances', v)} />
              <CurrencyInput label="Rent Paid" value={taxInput.salary.rentPaid} onChange={(v) => updateField('salary', 'rentPaid', v)} hint="(for HRA Calc)" />
              <div className="flex items-center space-x-2 pt-8">
                <Switch id="metro" checked={taxInput.salary.isMetro} onCheckedChange={(v) => updateField('salary', 'isMetro', v)} />
                <Label htmlFor="metro">Living in Metro City?</Label>
              </div>
            </CardContent>
          </Card>

          <Card id="houseProperty" className="scroll-mt-24 shadow-sm">
            <CardHeader>
              <CardTitle>House Property</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput label="Annual Rent Received" value={taxInput.houseProperty.annualRentReceived} onChange={(v) => updateField('houseProperty', 'annualRentReceived', v)} />
              <CurrencyInput label="Interest on Home Loan" value={taxInput.houseProperty.interestOnHomeLoan} onChange={(v) => updateField('houseProperty', 'interestOnHomeLoan', v)} />
              <div className="flex items-center space-x-2 pt-8">
                <Switch id="letout" checked={taxInput.houseProperty.isLetOut} onCheckedChange={(v) => updateField('houseProperty', 'isLetOut', v)} />
                <Label htmlFor="letout">Is Property Let Out?</Label>
              </div>
            </CardContent>
          </Card>

          <Card id="capitalGains" className="scroll-mt-24 shadow-sm">
            <CardHeader>
              <CardTitle>Capital Gains</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput label="Short Term (STCG)" value={taxInput.capitalGains.shortTermGains} onChange={(v) => updateField('capitalGains', 'shortTermGains', v)} />
              <CurrencyInput label="Long Term (LTCG)" value={taxInput.capitalGains.longTermGains} onChange={(v) => updateField('capitalGains', 'longTermGains', v)} />
            </CardContent>
          </Card>

          <Card id="business" className="scroll-mt-24 shadow-sm">
            <CardHeader>
              <CardTitle>Business / Profession</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput label="Presumptive Income (44AD/ADA)" value={taxInput.business.presumptiveIncome} onChange={(v) => updateField('business', 'presumptiveIncome', v)} />
            </CardContent>
          </Card>

          <Card id="otherSources" className="scroll-mt-24 shadow-sm">
            <CardHeader>
              <CardTitle>Other Sources</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput label="Interest Income" value={taxInput.otherSources.interestIncome} onChange={(v) => updateField('otherSources', 'interestIncome', v)} />
              <CurrencyInput label="Dividends" value={taxInput.otherSources.dividends} onChange={(v) => updateField('otherSources', 'dividends', v)} />
              <CurrencyInput label="Other Income" value={taxInput.otherSources.otherIncome} onChange={(v) => updateField('otherSources', 'otherIncome', v)} />
            </CardContent>
          </Card>

          <Card id="deductions" className="scroll-mt-24 shadow-sm border-t-4 border-t-secondary/50">
            <CardHeader>
              <CardTitle>Deductions (Chapter VI-A)</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput label="80C (ELSS/PPF/LIC)" value={taxInput.deductions.sec80C} onChange={(v) => updateField('deductions', 'sec80C', v)} hint={taxRules?.deductions?.sec80C?.limit ? `Max ${formatINR(taxRules.deductions.sec80C.limit)}` : ""} />
              <CurrencyInput label="80D (Health Insurance)" value={taxInput.deductions.sec80D} onChange={(v) => updateField('deductions', 'sec80D', v)} />
              <CurrencyInput label="80CCD(1B) (NPS)" value={taxInput.deductions.sec80CCD1B} onChange={(v) => updateField('deductions', 'sec80CCD1B', v)} hint="Max ₹50,000" />
              <CurrencyInput label="80G (Donations)" value={taxInput.deductions.sec80G} onChange={(v) => updateField('deductions', 'sec80G', v)} />
              <CurrencyInput label="80E (Ed Loan Interest)" value={taxInput.deductions.sec80E} onChange={(v) => updateField('deductions', 'sec80E', v)} />
              <CurrencyInput label="80TTA/TTB (Savings)" value={taxInput.deductions.sec80TTA} onChange={(v) => updateField('deductions', 'sec80TTA', v)} />
            </CardContent>
          </Card>

          {/* Comparison Table */}
          <Card className="mt-12 overflow-hidden shadow-md">
            <CardHeader className="bg-muted/50 border-b">
              <CardTitle className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-primary" />
                  Tax Comparison
                </span>
                {taxResult && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => exportTaxReportPDF(taxResult, taxInput)}
                    data-testid="button-export-pdf"
                    className="flex items-center gap-1.5 text-xs font-semibold border-primary/30 text-primary hover:bg-primary/5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export PDF
                  </Button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {calculateTax.isPending && !taxResult && (
                <div className="p-12 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
              )}
              {taxResult && (
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-muted text-muted-foreground uppercase text-xs">
                      <tr>
                        <th className="px-6 py-4 font-semibold">Component</th>
                        <th className="px-6 py-4 font-semibold text-right">Old Regime</th>
                        <th className="px-6 py-4 font-semibold text-right">New Regime</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      <tr>
                        <td className="px-6 py-3">Gross Income</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.oldRegime.grossIncome)}</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.newRegime.grossIncome)}</td>
                      </tr>
                      <tr>
                        <td className="px-6 py-3">Standard Deduction</td>
                        <td className="px-6 py-3 text-right text-secondary">{formatINR(taxResult.oldRegime.totalDeductions > 0 ? 50000 : 0)}</td>
                        <td className="px-6 py-3 text-right text-secondary">{formatINR(taxResult.newRegime.totalDeductions)}</td>
                      </tr>
                      <tr>
                        <td className="px-6 py-3">Total Deductions</td>
                        <td className="px-6 py-3 text-right text-secondary">{formatINR(taxResult.oldRegime.totalDeductions)}</td>
                        <td className="px-6 py-3 text-right text-muted-foreground">-</td>
                      </tr>
                      <tr className="bg-muted/20 font-medium">
                        <td className="px-6 py-3">Taxable Income</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.oldRegime.taxableIncome)}</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.newRegime.taxableIncome)}</td>
                      </tr>
                      <tr>
                        <td className="px-6 py-3">Tax Before Rebate</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.oldRegime.taxBeforeRebate)}</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.newRegime.taxBeforeRebate)}</td>
                      </tr>
                      <tr>
                        <td className="px-6 py-3">87A Rebate</td>
                        <td className="px-6 py-3 text-right text-secondary">{formatINR(taxResult.oldRegime.rebate87A)}</td>
                        <td className="px-6 py-3 text-right text-secondary">{formatINR(taxResult.newRegime.rebate87A)}</td>
                      </tr>
                      <tr>
                        <td className="px-6 py-3">Surcharge & Cess</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.oldRegime.surcharge + taxResult.oldRegime.cess)}</td>
                        <td className="px-6 py-3 text-right">{formatINR(taxResult.newRegime.surcharge + taxResult.newRegime.cess)}</td>
                      </tr>
                      <tr className="text-base">
                        <td className="px-6 py-4 font-bold">Total Tax Liability</td>
                        <td className={`px-6 py-4 font-bold text-right ${taxResult.recommendedRegime === 'old' ? 'text-secondary bg-secondary/10' : ''}`}>
                          {formatINR(taxResult.oldRegime.totalTax)}
                        </td>
                        <td className={`px-6 py-4 font-bold text-right ${taxResult.recommendedRegime === 'new' ? 'text-secondary bg-secondary/10' : ''}`}>
                          {formatINR(taxResult.newRegime.totalTax)}
                        </td>
                      </tr>
                      <tr className="text-xs text-muted-foreground bg-muted/10">
                        <td className="px-6 py-2">Effective Tax Rate</td>
                        <td className="px-6 py-2 text-right">{(taxResult.oldRegime.effectiveRate * 100).toFixed(1)}%</td>
                        <td className="px-6 py-2 text-right">{(taxResult.newRegime.effectiveRate * 100).toFixed(1)}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </main>

        {/* Right Sidebar */}
        <aside className="md:col-span-3 lg:col-span-3 py-4 space-y-6">
          <div className="sticky top-24 space-y-6">
            
            {taxResult && (
              <Card className="border-secondary shadow-md overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-secondary"></div>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">Recommendation</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-3xl font-black text-secondary uppercase tracking-tight">
                      {taxResult.recommendedRegime}
                    </span>
                    <span className="text-lg font-medium text-foreground">Regime</span>
                  </div>
                  {taxResult.savings > 0 && (
                    <p className="text-sm font-medium text-secondary bg-secondary/10 px-3 py-1.5 rounded-md inline-block">
                      Saves {formatINR(taxResult.savings)}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-3 border-b">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Info className="w-4 h-4 text-primary" />
                  Tax Planning Tips
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4 text-sm">
                {(!taxInput.deductions.sec80C || taxInput.deductions.sec80C < 150000) && (
                  <div className="flex gap-2 items-start">
                    <span>💡</span>
                    <p>Invest <span className="font-semibold">{formatINR(150000 - (taxInput.deductions.sec80C || 0))}</span> more in ELSS/PPF/EPF to maximize 80C limit.</p>
                  </div>
                )}
                {(!taxInput.deductions.sec80CCD1B || taxInput.deductions.sec80CCD1B < 50000) && (
                  <div className="flex gap-2 items-start">
                    <span>💡</span>
                    <p>Invest <span className="font-semibold">{formatINR(50000 - (taxInput.deductions.sec80CCD1B || 0))}</span> in NPS (80CCD(1B)) for additional deduction.</p>
                  </div>
                )}
                {(!taxInput.deductions.sec80D || taxInput.deductions.sec80D === 0) && (
                  <div className="flex gap-2 items-start">
                    <span>💡</span>
                    <p>Buy health insurance to claim 80D deduction up to ₹25,000 (₹50,000 for seniors).</p>
                  </div>
                )}
                {(taxInput.salary?.hra ?? 0) > 0 && (taxInput.salary?.rentPaid ?? 0) === 0 && (
                  <div className="flex gap-2 items-start">
                    <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <p>You receive HRA but haven't entered Rent Paid. Enter rent to claim exemption.</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Alert className="bg-primary/5 border-primary/20">
              <AlertCircle className="h-4 w-4 text-primary" />
              <AlertTitle className="text-primary font-semibold">Note on New Regime</AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground mt-1">
                New regime offers lower rates but removes most Chapter VI-A deductions. It's usually beneficial if your total deductions are less than ₹3.75L.
              </AlertDescription>
            </Alert>
          </div>
        </aside>

      </div>

      <footer className="w-full border-t py-6 bg-card text-center text-sm text-muted-foreground">
        Copyright ©️ By Shivansh Mishra
      </footer>

      <KnowledgeCenterModal open={isModalOpen} onOpenChange={setIsModalOpen} />
    </div>
  );
}
