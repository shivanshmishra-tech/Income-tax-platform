import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  useGetLegalDocuments,
  useSearchLegalDocuments,
  LegalDocument,
  LegalDocumentType,
} from "@workspace/api-client-react";
import { AppNav } from "@/components/app-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Calculator, Search, ExternalLink, AlertTriangle,
  CheckCircle, Clock, FileText, ShieldAlert, ChevronDown, ChevronUp
} from "lucide-react";

const TYPE_COLORS: Record<string, string> = {
  Notification: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  Circular: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400",
  Order: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  Act: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  FinanceAct: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400",
  Rule: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400",
  Amendment: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  Clarification: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400",
  "Press Release": "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400",
};

const OFFICIAL_SOURCES = [
  { name: "Income Tax India Portal", url: "https://incometaxindia.gov.in", desc: "Acts, rules, notifications, ITR forms" },
  { name: "CBDT Official", url: "https://www.cbdt.gov.in", desc: "Circulars, orders, clarifications" },
  { name: "Dept. of Revenue", url: "https://dor.gov.in", desc: "Revenue policy & legislation" },
  { name: "e-Gazette of India", url: "https://egazette.gov.in", desc: "Enacted legislation & notifications" },
  { name: "IT e-Filing Portal", url: "https://eportal.incometax.gov.in", desc: "ITR filing, AIS, refund status" },
];

function VerificationBadge({ status }: { status: string }) {
  if (status === "Verified")
    return <span className="flex items-center gap-1 text-xs font-semibold text-green-600 dark:text-green-400"><CheckCircle className="w-3 h-3" /> Verified</span>;
  return <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400"><ShieldAlert className="w-3 h-3" /> Verify Required</span>;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    Active: "bg-green-500/10 text-green-700 dark:text-green-400",
    PendingReview: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    Superseded: "bg-gray-100 text-gray-600",
    Repealed: "bg-red-100 text-red-600",
    Rejected: "bg-red-100 text-red-600",
  };
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${colors[status] ?? "bg-muted text-muted-foreground"}`}>{status}</span>;
}

function DocCard({ doc, onClick }: { doc: LegalDocument; onClick: () => void }) {
  return (
    <Card
      className="group cursor-pointer shadow-sm hover:shadow-md border transition-all hover:border-primary/30 bg-card flex flex-col"
      onClick={onClick}
    >
      <CardContent className="p-4 flex flex-col gap-3 h-full">
        <div className="flex items-start justify-between gap-2">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${TYPE_COLORS[doc.type] ?? "bg-muted text-muted-foreground"}`}>
            {doc.type}
          </span>
          <StatusBadge status={doc.status} />
        </div>

        {doc.docNumber && (
          <p className="text-[11px] text-muted-foreground font-mono">{doc.docNumber}</p>
        )}

        <h3 className="text-sm font-semibold text-foreground leading-snug line-clamp-2 group-hover:text-primary transition-colors">
          {doc.title}
        </h3>

        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 flex-1">
          {doc.summary}
        </p>

        <div className="flex items-center justify-between pt-1 border-t border-border/50">
          <span className="text-[10px] text-muted-foreground">
            Effective: {doc.effectiveDate}
          </span>
          <VerificationBadge status={doc.verificationStatus} />
        </div>

        {(doc.sections ?? []).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {(doc.sections ?? []).slice(0, 5).map(s => (
              <span key={s} className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono font-semibold">§{s}</span>
            ))}
            {(doc.sections ?? []).length > 5 && <span className="text-[10px] text-muted-foreground">+{(doc.sections ?? []).length - 5} more</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function DocDetailDialog({ doc, open, onClose }: { doc: LegalDocument | null; open: boolean; onClose: () => void }) {
  const [expanded, setExpanded] = useState(false);
  if (!doc) return null;
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${TYPE_COLORS[doc.type] ?? ""}`}>{doc.type}</span>
            <StatusBadge status={doc.status} />
            <VerificationBadge status={doc.verificationStatus} />
          </div>
          <DialogTitle className="text-base font-bold leading-snug">{doc.title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {doc.verificationStatus !== "Verified" && (
            <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-xs text-amber-700 dark:text-amber-400">
                This document is marked as <strong>Verification Required</strong>. Always confirm details against the official government source before relying on it for tax filing.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3 text-sm">
            {doc.docNumber && <div><span className="text-muted-foreground text-xs uppercase tracking-wide font-semibold">Document Number</span><p className="font-mono font-medium mt-0.5">{doc.docNumber}</p></div>}
            <div><span className="text-muted-foreground text-xs uppercase tracking-wide font-semibold">Effective Date</span><p className="font-medium mt-0.5">{doc.effectiveDate}</p></div>
            {doc.approvedDate && <div><span className="text-muted-foreground text-xs uppercase tracking-wide font-semibold">Added On</span><p className="font-medium mt-0.5">{doc.approvedDate}</p></div>}
          </div>

          <div>
            <p className="text-xs uppercase tracking-wide font-semibold text-muted-foreground mb-1.5">Summary</p>
            <p className="text-sm text-foreground leading-relaxed">{doc.summary}</p>
          </div>

          {(doc.sections ?? []).length > 0 && (
            <div>
              <p className="text-xs uppercase tracking-wide font-semibold text-muted-foreground mb-1.5">Relevant Sections</p>
              <div className="flex flex-wrap gap-1.5">
                {(doc.sections ?? []).map(s => <Badge key={s} variant="secondary" className="font-mono text-xs">§ {s}</Badge>)}
              </div>
            </div>
          )}

          {(doc.rules ?? []).length > 0 && (
            <div>
              <p className="text-xs uppercase tracking-wide font-semibold text-muted-foreground mb-1.5">Rules</p>
              <div className="flex flex-wrap gap-1.5">
                {(doc.rules ?? []).map(r => <Badge key={r} variant="outline" className="text-xs">{r}</Badge>)}
              </div>
            </div>
          )}

          {(doc.keywords ?? []).length > 0 && (
            <div>
              <p className="text-xs uppercase tracking-wide font-semibold text-muted-foreground mb-1.5">Keywords</p>
              <div className="flex flex-wrap gap-1">
                {(doc.keywords ?? []).map(k => <span key={k} className="text-[11px] bg-muted text-muted-foreground px-2 py-0.5 rounded">{k}</span>)}
              </div>
            </div>
          )}

          {(doc.amendmentHistory ?? []).length > 0 && (
            <div>
              <button className="flex items-center gap-1 text-xs uppercase tracking-wide font-semibold text-muted-foreground mb-1.5" onClick={() => setExpanded(!expanded)}>
                Amendment History ({(doc.amendmentHistory ?? []).length})
                {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              {expanded && (
                <div className="space-y-1.5">
                  {(doc.amendmentHistory ?? []).map((h, i) => (
                    <div key={i} className="text-xs bg-muted/40 rounded p-2.5">
                      <span className="font-semibold">{h.date}</span>{" — "}{h.description}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {doc.sourceUrl && (
            <div className="pt-2 border-t">
              <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline font-medium">
                <ExternalLink className="w-3.5 h-3.5" /> View Official Source
              </a>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const DOC_TYPES: LegalDocumentType[] = ["Notification", "Circular", "Order", "Act", "Rule", "Amendment", "FinanceAct", "Budget", "Press Release", "Clarification"];

export default function ResearchCenter() {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [selectedDoc, setSelectedDoc] = useState<LegalDocument | null>(null);

  const isSearching = query.trim().length > 0 || (typeFilter !== "" && typeFilter !== "all");

  const { data: allDocs } = useGetLegalDocuments({ limit: 50 });
  const { data: searchResults } = useSearchLegalDocuments(
    { q: query, type: typeFilter !== "all" ? (typeFilter as LegalDocumentType) : undefined },
    { query: { enabled: isSearching, queryKey: ["searchLegal", query, typeFilter] } }
  );

  const displayDocs = useMemo(() => {
    if (isSearching) return searchResults?.documents ?? [];
    return (allDocs?.documents ?? []).filter(d => d.status !== "Rejected");
  }, [isSearching, allDocs, searchResults]);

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
          <Badge variant="secondary" className="text-xs font-semibold">Legal Research</Badge>
        </div>
      </header>

      <AppNav />

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <h2 className="text-2xl font-black text-foreground mb-1">Legal Research Center</h2>
          <p className="text-sm text-muted-foreground">Searchable database of CBDT notifications, circulars, orders, and acts</p>
        </div>

        {/* Search + Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <Input
              className="pl-9 h-10"
              placeholder="Search by keyword, section, circular number, rule..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-full sm:w-52 h-10">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {DOC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Official Source Warning */}
        <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-xs text-amber-700 dark:text-amber-400">
            <strong>Always verify against official government sources.</strong> Documents marked "Verification Required" have not been cross-checked against the official gazette. Do not use them for actual tax filing without independent verification.
          </AlertDescription>
        </Alert>

        {/* Results */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm font-semibold text-muted-foreground">
              {isSearching ? `Search results: ${displayDocs.length} found` : `${displayDocs.length} documents`}
            </p>
            {isSearching && (
              <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => { setQuery(""); setTypeFilter("all"); }}>
                Clear filters
              </Button>
            )}
          </div>

          {displayDocs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <FileText className="w-12 h-12 mb-3 opacity-30" />
              <p className="text-sm font-medium">No documents found</p>
              <p className="text-xs mt-1">Try different search terms or remove filters</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {displayDocs.map(doc => (
                <DocCard key={doc.id} doc={doc} onClick={() => setSelectedDoc(doc)} />
              ))}
            </div>
          )}
        </div>

        {/* Official Sources */}
        <div className="pt-4 border-t">
          <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground mb-4">Official Government Sources</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {OFFICIAL_SOURCES.map(src => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 p-3 rounded-lg border bg-card hover:bg-muted/30 hover:border-primary/30 transition-all group"
              >
                <ExternalLink className="w-4 h-4 text-primary shrink-0 mt-0.5 group-hover:scale-110 transition-transform" />
                <div>
                  <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{src.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{src.desc}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </main>

      <DocDetailDialog doc={selectedDoc} open={selectedDoc !== null} onClose={() => setSelectedDoc(null)} />
    </div>
  );
}
