import { memo } from "react";
import { TaxpayerType, AgeCategory, FiscalYearList } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";

interface ConfigBarProps {
  taxpayerType: TaxpayerType;
  ageCategory: AgeCategory;
  fiscalYear: string;
  bodyCorporateRateIndex?: number;
  availableYears: FiscalYearList | undefined;
  onUpdate: (field: string, value: any) => void;
}

export const ConfigBar = memo(({ taxpayerType, ageCategory, fiscalYear, bodyCorporateRateIndex, availableYears, onUpdate }: ConfigBarProps) => {
  return (
    <div className="sticky top-16 z-30 w-full border-b bg-card shadow-sm px-4 py-3 flex flex-wrap items-center gap-4">
      <div className="flex-1 min-w-[140px] space-y-1">
        <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Taxpayer</Label>
        <Select value={taxpayerType} onValueChange={(v) => onUpdate("taxpayerType", v as TaxpayerType)}>
          <SelectTrigger className="h-9 w-full bg-background border-border" data-testid="select-taxpayer">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Individual">Individual</SelectItem>
            <SelectItem value="HUF">HUF</SelectItem>
            <SelectItem value="Firm">Firm</SelectItem>
            <SelectItem value="LLP">LLP</SelectItem>
            <SelectItem value="BodyCorporate">Body Corporate</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {(taxpayerType === "Individual" || taxpayerType === "HUF") && (
        <div className="flex-1 min-w-[140px] space-y-1">
          <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Age Group</Label>
          <Select value={ageCategory} onValueChange={(v) => onUpdate("ageCategory", v as AgeCategory)}>
            <SelectTrigger className="h-9 w-full bg-background border-border" data-testid="select-age">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="BelowSixty">&lt; 60 Years</SelectItem>
              <SelectItem value="SeniorCitizen">60-80 Years</SelectItem>
              <SelectItem value="SuperSenior">&gt; 80 Years</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {taxpayerType === "BodyCorporate" && (
        <div className="flex-1 min-w-[140px] space-y-1">
          <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Rate Type</Label>
          <Select value={bodyCorporateRateIndex?.toString() || "0"} onValueChange={(v) => onUpdate("bodyCorporateRateIndex", parseInt(v, 10))}>
            <SelectTrigger className="h-9 w-full bg-background border-border" data-testid="select-corporate-rate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Domestic Co. (&lt;400Cr)</SelectItem>
              <SelectItem value="1">Domestic Co. (Other)</SelectItem>
              <SelectItem value="2">Section 115BAA</SelectItem>
              <SelectItem value="3">Foreign Co.</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="flex-1 min-w-[120px] space-y-1">
        <Label className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Fiscal Year</Label>
        <Select value={fiscalYear} onValueChange={(v) => onUpdate("fiscalYear", v)}>
          <SelectTrigger className="h-9 w-full bg-background border-border" data-testid="select-year">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {availableYears?.years.map(y => (
              <SelectItem key={y} value={y}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
});

ConfigBar.displayName = "ConfigBar";
