import { useState } from "react";
import { Link } from "wouter";
import { useGetSectionMappings, SectionMapping } from "@workspace/api-client-react";
import { AppNav } from "@/components/app-nav";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import {
  Calculator, Search, AlertTriangle, ChevronDown, ChevronUp,
  CheckCircle, ShieldAlert, ArrowRight, HelpCircle, Minus
} from "lucide-react";

const STATUS_COLORS: Record<string, string> = {
  Mapped: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  VerificationRequired: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  Unmapped: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  Modified: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  New: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  Removed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};

const STATUS_ICON: Record<string, React.ElementType> = {
  Mapped: CheckCircle,
  VerificationRequired: ShieldAlert,
  Unmapped: Minus,
  Modified: ArrowRight,
  New: ArrowRight,
  Removed: Minus,
};

const MAPPING_STATUSES = ["Mapped", "VerificationRequired", "Unmapped", "Modified", "New", "Removed"];

function MappingRow({ m }: { m: SectionMapping }) {
  const [expanded, setExpanded] = useState(false);
  const StatusIcon = STATUS_ICON[m.mappingStatus] ?? HelpCircle;

  return (
    <div className={`border rounded-lg bg-card shadow-sm transition-all ${expanded ? "ring-1 ring-primary/20" : ""}`}>
      <button
        className="w-full flex items-start gap-4 p-4 text-left hover:bg-muted/20 transition-colors rounded-lg"
        onClick={() => setExpanded(!expanded)}
      >
        {/* 1961 Section */}
        <div className="shrink-0 w-20">
          <span className="inline-block bg-primary/10 text-primary text-sm font-mono font-bold px-2 py-1 rounded">
            § {m.act1961Section}
          </span>
        </div>

        {/* 1961 Heading */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">{m.heading1961}</p>
          {m.act1961Chapter && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">{m.act1961Chapter}</p>
          )}
        </div>

        {/* Arrow */}
        <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />

        {/* 2025 Section */}
        <div className="shrink-0 w-28 text-right">
          {m.act2025Section && m.act2025Section !== "Verification Required" ? (
            <span className="inline-block bg-secondary/10 text-secondary text-sm font-mono font-bold px-2 py-1 rounded">
              § {m.act2025Section}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground italic">Pending</span>
          )}
        </div>

        {/* Status */}
        <div className="shrink-0 flex items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full ${STATUS_COLORS[m.mappingStatus] ?? ""}`}>
            <StatusIcon className="w-3 h-3" />
            {m.mappingStatus}
          </span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground ml-1" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-1" />}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t mx-4 space-y-3 text-sm">
          {m.heading2025 && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold mb-0.5">IT Act 2025 Heading</p>
              <p className="text-sm">{m.heading2025}</p>
            </div>
          )}
          {m.notes && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold mb-0.5">Notes</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{m.notes}</p>
            </div>
          )}
          <div className="flex items-center gap-3">
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold mb-0.5">Verification Status</p>
              {m.verificationStatus === "Verified" ? (
                <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400 font-semibold"><CheckCircle className="w-3 h-3" /> Verified</span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-semibold"><ShieldAlert className="w-3 h-3" /> Verification Required</span>
              )}
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide font-semibold mb-0.5">Effective From</p>
              <p className="text-xs font-medium">{m.effectiveFrom}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SectionMapper() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data } = useGetSectionMappings({
    search: search || undefined,
    mappingStatus: statusFilter !== "all" ? statusFilter : undefined,
  });

  const mappings = data?.mappings ?? [];

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="sticky top-0 z-40 w-full border-b bg-background shadow-sm">
        <div className="w-full flex h-16 items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-sm">
                <Calculator className="w-5 h-5 text-white" />
              </div>
              <span className="text-lg font-bold tracking-tight text-foreground hidden sm:block">Shivansh Income Tax Platform 2026</span>
              <span className="text-lg font-bold tracking-tight text-foreground sm:hidden">Tax Platform 2026</span>
          </Link>
          <Badge variant="secondary" className="text-xs font-semibold">Section Mapper</Badge>
        </div>
      </header>

      <AppNav />

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <h2 className="text-2xl font-black text-foreground mb-1">Section Mapping Tool</h2>
          <p className="text-sm text-muted-foreground">Cross-reference IT Act 1961 sections with the new IT Act 2025</p>
        </div>

        <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-xs text-amber-700 dark:text-amber-400">
            <strong>Important:</strong> The Income-tax Act 2025 section numbers are subject to Parliamentary enactment and official gazette notification. All 2025 section mappings are currently marked "Verification Required" and should not be relied upon until confirmed from <a href="https://egazette.gov.in" target="_blank" rel="noopener noreferrer" className="underline font-semibold">egazette.gov.in</a> or <a href="https://incometaxindia.gov.in" target="_blank" rel="noopener noreferrer" className="underline font-semibold">incometaxindia.gov.in</a>.
          </AlertDescription>
        </Alert>

        {/* Search + Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              className="pl-9 h-10"
              placeholder="Search by section number, keyword, or heading..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-52 h-10">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              {MAPPING_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Stats Row */}
        <div className="flex flex-wrap gap-3">
          <Card className="shadow-sm">
            <CardContent className="px-4 py-2 flex items-center gap-2">
              <span className="text-lg font-black text-foreground">{data?.total ?? 0}</span>
              <span className="text-xs text-muted-foreground font-semibold">Total Sections</span>
            </CardContent>
          </Card>
          <Card className="shadow-sm bg-amber-50 dark:bg-amber-950/20 border-amber-200">
            <CardContent className="px-4 py-2 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500" />
              <span className="text-sm font-bold text-amber-700 dark:text-amber-400">
                {(data?.mappings ?? []).filter(m => (m as SectionMapping).verificationStatus === "VerificationRequired").length} pending verification
              </span>
            </CardContent>
          </Card>
        </div>

        {/* Table Header (desktop) */}
        <div className="hidden md:grid grid-cols-[80px_1fr_32px_128px_180px_36px] gap-4 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-b">
          <span>1961 §</span>
          <span>IT Act 1961 Heading</span>
          <span />
          <span>2025 §</span>
          <span>Mapping Status</span>
          <span />
        </div>

        {/* Mapping Rows */}
        <div className="space-y-2">
          {mappings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <HelpCircle className="w-12 h-12 mb-3 opacity-30" />
              <p className="text-sm font-medium">No mappings found</p>
              <p className="text-xs mt-1">Try different search terms</p>
            </div>
          ) : (
            (mappings as SectionMapping[]).map(m => <MappingRow key={m.id} m={m} />)
          )}
        </div>
      </main>
    </div>
  );
}
