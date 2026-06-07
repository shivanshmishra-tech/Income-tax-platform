import { useState, useRef } from "react";
import ExcelJS from "exceljs";
import { TaxInput } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Upload, CheckCircle, AlertTriangle, FileText, FileSpreadsheet, Info } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (partial: Partial<TaxInput>) => void;
}

const FIELD_ALIASES: Record<string, string[]> = {
  "salary.basic":           ["basic_salary", "basicsalary", "basic", "basic_pay", "gross_basic"],
  "salary.hra":             ["hra", "house_rent_allowance", "hrareceived", "hra_received"],
  "salary.lta":             ["lta", "leave_travel_allowance", "ltareceived"],
  "salary.otherAllowances": ["other_allowances", "otherallowances", "special_allowance", "da", "dearness_allowance"],
  "salary.rentPaid":        ["rent_paid", "rentpaid", "rent", "monthly_rent"],
  "salary.isMetro":         ["is_metro", "ismetro", "metro", "metro_city"],
  "houseProperty.annualRentReceived":  ["annual_rent", "annualrentreceived", "rental_income"],
  "houseProperty.interestOnHomeLoan":  ["home_loan_interest", "interestonhomeloan", "housing_loan_interest"],
  "houseProperty.isLetOut":            ["is_let_out", "isletout", "let_out"],
  "capitalGains.shortTermGains":       ["stcg", "short_term_gains", "shorttermgains", "stcg_income"],
  "capitalGains.longTermGains":        ["ltcg", "long_term_gains", "longtermgains", "ltcg_income"],
  "business.presumptiveIncome":        ["business_income", "presumptiveincome", "44ad_income"],
  "business.actualProfitLoss":         ["profit_loss", "actual_profit", "actualprofitloss"],
  "otherSources.interestIncome":       ["interest_income", "interestincome", "fd_interest"],
  "otherSources.dividends":            ["dividends", "dividend_income"],
  "otherSources.otherIncome":          ["other_income", "otherincome", "misc_income"],
  "deductions.sec80C":     ["80c", "sec80c", "sec_80c", "deduction_80c", "ppf", "elss"],
  "deductions.sec80D":     ["80d", "sec80d", "sec_80d", "health_insurance", "mediclaim"],
  "deductions.sec80CCD1B": ["80ccd1b", "nps", "nps_contribution", "additional_nps"],
  "deductions.sec80G":     ["80g", "sec80g", "donations"],
  "deductions.sec80E":     ["80e", "sec80e", "education_loan"],
  "deductions.sec80TTA":   ["80tta", "sec80tta"],
  "deductions.sec80TTB":   ["80ttb", "sec80ttb"],
  "deductions.sec80EEA":   ["80eea", "sec80eea"],
  "deductions.sec80GG":    ["80gg", "sec80gg"],
};

function coerce(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") return parseFloat(v.replace(/[^0-9.-]/g, "")) || 0;
  return 0;
}
function toBool(v: unknown): boolean {
  return v === true || v === "true" || v === "yes" || v === "1" || v === 1;
}

function flattenObj(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && v !== undefined && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, flattenObj(v as Record<string, unknown>, key));
    } else {
      out[key.toLowerCase().replace(/\s+/g, "_")] = v;
    }
  }
  return out;
}

function mapToTaxInput(data: Record<string, unknown>): { partial: Partial<TaxInput>; found: string[]; notFound: string[] } {
  const flat = flattenObj(data);
  const found: string[] = [];
  const notFound: string[] = [];
  const salary: Record<string, unknown> = {};
  const houseProperty: Record<string, unknown> = {};
  const capitalGains: Record<string, unknown> = {};
  const business: Record<string, unknown> = {};
  const otherSources: Record<string, unknown> = {};
  const deductions: Record<string, unknown> = {};
  const sections: Record<string, Record<string, unknown>> = { salary, houseProperty, capitalGains, business, otherSources, deductions };

  for (const [target, aliases] of Object.entries(FIELD_ALIASES)) {
    const [section, field] = target.split(".");
    const matchedAlias = aliases.find(a => a in flat);
    if (matchedAlias !== undefined) {
      const raw = flat[matchedAlias];
      const isBool = field === "isMetro" || field === "isLetOut";
      sections[section][field] = isBool ? toBool(raw) : coerce(raw);
      found.push(target);
    } else {
      notFound.push(target);
    }
  }
  const partial: Partial<TaxInput> = {};
  if (Object.keys(salary).length) partial.salary = salary as TaxInput["salary"];
  if (Object.keys(houseProperty).length) partial.houseProperty = houseProperty as TaxInput["houseProperty"];
  if (Object.keys(capitalGains).length) partial.capitalGains = capitalGains as TaxInput["capitalGains"];
  if (Object.keys(business).length) partial.business = business as TaxInput["business"];
  if (Object.keys(otherSources).length) partial.otherSources = otherSources as TaxInput["otherSources"];
  if (Object.keys(deductions).length) partial.deductions = deductions as TaxInput["deductions"];
  return { partial, found, notFound: notFound.slice(0, 12) };
}

const JSON_TEMPLATE = JSON.stringify({
  basic_salary: 800000,
  hra: 200000,
  lta: 30000,
  other_allowances: 120000,
  rent_paid: 180000,
  is_metro: true,
  home_loan_interest: 200000,
  stcg: 0,
  ltcg: 0,
  interest_income: 10000,
  "80c": 150000,
  "80d": 25000,
  nps: 50000,
}, null, 2);

export function ImportModal({ open, onOpenChange, onApply }: ImportModalProps) {
  const [jsonText, setJsonText] = useState("");
  const [preview, setPreview] = useState<{ found: string[]; notFound: string[]; partial: Partial<TaxInput> } | null>(null);
  const [error, setError] = useState("");
  const [excelLoading, setExcelLoading] = useState(false);
  const jsonFileRef = useRef<HTMLInputElement>(null);
  const excelFileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleParseJson = (text: string) => {
    setError("");
    setPreview(null);
    if (!text.trim()) return;
    try {
      const data = JSON.parse(text);
      const result = mapToTaxInput(data);
      setPreview(result);
    } catch {
      setError("Invalid JSON. Please check the format.");
    }
  };

  const handleJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then(text => { setJsonText(text); handleParseJson(text); });
  };

  const handleExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelLoading(true);
    setError("");
    setPreview(null);
    try {
      const ab = await file.arrayBuffer();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(ab);
      const ws = wb.worksheets[0];
      const data: Record<string, unknown> = {};
      ws.eachRow(row => {
        if (row.cellCount >= 2) {
          const key = String(row.getCell(1).value ?? "").trim().toLowerCase().replace(/\s+/g, "_");
          const val = row.getCell(2).value;
          if (key) data[key] = val;
        }
      });
      const result = mapToTaxInput(data);
      setPreview(result);
    } catch {
      setError("Could not parse Excel file. Ensure it is a valid .xlsx with key-value pairs in columns A & B.");
    } finally {
      setExcelLoading(false);
    }
  };

  const handleApply = () => {
    if (!preview?.partial) return;
    onApply(preview.partial);
    toast({ title: "Data imported", description: `${preview.found.length} field${preview.found.length !== 1 ? "s" : ""} applied to the calculator.` });
    onOpenChange(false);
    setPreview(null);
    setJsonText("");
    setError("");
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([JSON_TEMPLATE], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "tax_import_template.json";
    a.click();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="w-4 h-4" /> Auto-fill Calculator from File
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="json" className="mt-2">
          <TabsList className="w-full">
            <TabsTrigger value="json" className="flex-1 text-xs">
              <FileText className="w-3.5 h-3.5 mr-1.5" /> JSON
            </TabsTrigger>
            <TabsTrigger value="excel" className="flex-1 text-xs">
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" /> Excel
            </TabsTrigger>
          </TabsList>

          {/* JSON Tab */}
          <TabsContent value="json" className="space-y-4 mt-4">
            <Alert className="border-blue-300 bg-blue-50 dark:bg-blue-950/20">
              <Info className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-xs text-blue-700 dark:text-blue-400">
                Paste your JSON or upload a JSON file. Keys like <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded">basic_salary</code>, <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded">80c</code>, <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded">nps</code>, <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded">hra</code> are automatically mapped.
              </AlertDescription>
            </Alert>

            <Textarea
              rows={6}
              placeholder='{ "basic_salary": 800000, "hra": 200000, "80c": 150000, "nps": 50000, ... }'
              value={jsonText}
              onChange={e => { setJsonText(e.target.value); handleParseJson(e.target.value); }}
              className="font-mono text-xs"
            />

            <div className="flex gap-2">
              <input type="file" accept=".json" ref={jsonFileRef} className="hidden" onChange={handleJsonFile} />
              <Button variant="outline" size="sm" className="text-xs h-8" onClick={() => jsonFileRef.current?.click()}>
                <Upload className="w-3 h-3 mr-1.5" /> Upload JSON
              </Button>
              <Button variant="ghost" size="sm" className="text-xs h-8" onClick={handleDownloadTemplate}>
                Download Template
              </Button>
            </div>
          </TabsContent>

          {/* Excel Tab */}
          <TabsContent value="excel" className="space-y-4 mt-4">
            <Alert className="border-blue-300 bg-blue-50 dark:bg-blue-950/20">
              <Info className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-xs text-blue-700 dark:text-blue-400">
                Upload an <strong>.xlsx</strong> file where <strong>Column A</strong> contains field names (e.g. <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded">basic_salary</code>) and <strong>Column B</strong> contains the values.
              </AlertDescription>
            </Alert>

            <input type="file" accept=".xlsx,.xls" ref={excelFileRef} className="hidden" onChange={e => void handleExcelFile(e)} />
            <div
              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:bg-muted/30 transition-colors"
              onClick={() => excelFileRef.current?.click()}
            >
              <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-sm font-medium text-muted-foreground">{excelLoading ? "Parsing Excel..." : "Click to upload .xlsx file"}</p>
              <p className="text-xs text-muted-foreground mt-1">Supported: .xlsx, .xls</p>
            </div>
          </TabsContent>
        </Tabs>

        {/* Error */}
        {error && (
          <Alert className="border-red-300 bg-red-50 dark:bg-red-950/20">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            <AlertDescription className="text-xs text-red-700 dark:text-red-400">{error}</AlertDescription>
          </Alert>
        )}

        {/* Preview */}
        {preview && (
          <div className="space-y-3 p-3 rounded-lg bg-muted/30 border">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-500" />
              <p className="text-sm font-semibold text-foreground">
                {preview.found.length} field{preview.found.length !== 1 ? "s" : ""} recognised
              </p>
            </div>
            {preview.found.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {preview.found.map(f => <Badge key={f} variant="secondary" className="text-[10px] font-mono">{f}</Badge>)}
              </div>
            )}
            {preview.found.length === 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400">No recognisable fields found. Check that your JSON uses standard key names like <code>basic_salary</code>, <code>hra</code>, <code>80c</code>.</p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleApply} disabled={!preview || preview.found.length === 0}>
            Apply to Calculator ({preview?.found.length ?? 0} fields)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
