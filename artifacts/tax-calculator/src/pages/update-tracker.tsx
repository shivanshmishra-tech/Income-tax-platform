import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetLegalDashboard,
  useGetLegalDocuments,
  useApproveLegalDocument,
  useRejectLegalDocument,
  useCreateLegalDocument,
  LegalDocument,
  LegalDocumentInput,
  LegalDocumentType,
} from "@workspace/api-client-react";
import { AppNav } from "@/components/app-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Calculator, CheckCircle, XCircle, Clock, Plus, ExternalLink,
  FileText, ShieldAlert, BellRing, AlertTriangle, RefreshCw
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const OFFICIAL_SOURCES = [
  { name: "Income Tax India Portal", url: "https://incometaxindia.gov.in", desc: "Acts, rules, notifications", icon: "🏛️" },
  { name: "CBDT Official Website", url: "https://www.cbdt.gov.in", desc: "Circulars, orders", icon: "📋" },
  { name: "Department of Revenue", url: "https://dor.gov.in", desc: "Revenue policy & legislation", icon: "🏢" },
  { name: "e-Gazette of India", url: "https://egazette.gov.in", desc: "Official gazette notifications", icon: "📰" },
];

const DOC_TYPES: LegalDocumentType[] = ["Notification", "Circular", "Order", "Act", "Rule", "Amendment", "FinanceAct", "Budget", "Press Release", "Clarification"];

const emptyInput: LegalDocumentInput = {
  type: "Notification",
  docNumber: "",
  title: "",
  effectiveDate: new Date().toISOString().slice(0, 10),
  summary: "",
  sections: [],
  rules: [],
  keywords: [],
  sourceUrl: "",
};

function StatBox({ label, value, urgent }: { label: string; value: number; urgent?: boolean }) {
  return (
    <Card className={`shadow-sm ${urgent && value > 0 ? "border-amber-400 bg-amber-50 dark:bg-amber-950/20" : ""}`}>
      <CardContent className="p-4 text-center">
        <p className={`text-3xl font-black ${urgent && value > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>{value}</p>
        <p className="text-xs text-muted-foreground font-semibold mt-0.5 uppercase tracking-wide">{label}</p>
      </CardContent>
    </Card>
  );
}

function PendingDocCard({ doc, onApprove, onReject }: { doc: LegalDocument; onApprove: (id: string, notes?: string) => void; onReject: (id: string, reason: string) => void }) {
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <Card className="shadow-sm border-amber-200 bg-amber-50/50 dark:bg-amber-950/10">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <Badge variant="secondary" className="text-[10px]">{doc.type}</Badge>
          <span className="text-[10px] text-muted-foreground">{doc.addedDate}</span>
        </div>
        <div>
          <p className="text-sm font-semibold leading-snug">{doc.title}</p>
          {doc.docNumber && <p className="text-xs font-mono text-muted-foreground mt-0.5">{doc.docNumber}</p>}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-3">{doc.summary}</p>

        {(doc.sections ?? []).length > 0 && (
          <div className="flex flex-wrap gap-1">
            {(doc.sections ?? []).map(s => <span key={s} className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-mono font-semibold">§{s}</span>)}
          </div>
        )}

        {doc.sourceUrl && (
          <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
            <ExternalLink className="w-3 h-3" /> Verify source
          </a>
        )}

        {rejectMode ? (
          <div className="space-y-2 pt-1">
            <Input placeholder="Reason for rejection..." value={reason} onChange={e => setReason(e.target.value)} className="h-8 text-xs" />
            <div className="flex gap-2">
              <Button size="sm" variant="destructive" className="flex-1 h-8 text-xs" onClick={() => { if (reason.trim()) onReject(doc.id, reason); }}>
                <XCircle className="w-3 h-3 mr-1" /> Confirm Reject
              </Button>
              <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setRejectMode(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2 pt-1">
            <Button size="sm" className="flex-1 h-8 text-xs bg-green-600 hover:bg-green-700 text-white" onClick={() => onApprove(doc.id)}>
              <CheckCircle className="w-3 h-3 mr-1" /> Approve
            </Button>
            <Button size="sm" variant="outline" className="flex-1 h-8 text-xs text-red-600 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/20" onClick={() => setRejectMode(true)}>
              <XCircle className="w-3 h-3 mr-1" /> Reject
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function UpdateTracker() {
  const [addDocOpen, setAddDocOpen] = useState(false);
  const [newDoc, setNewDoc] = useState<LegalDocumentInput>(emptyInput);
  const [sectionsStr, setSectionsStr] = useState("");
  const [keywordsStr, setKeywordsStr] = useState("");
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: stats, refetch: refetchStats } = useGetLegalDashboard();
  const { data: pendingDocs } = useGetLegalDocuments({ status: "PendingReview", limit: 50 });
  const { data: recentDocs } = useGetLegalDocuments({ status: "Active", limit: 6 });

  const approve = useApproveLegalDocument({
    mutation: {
      onSuccess: () => {
        void qc.invalidateQueries();
        toast({ title: "Document approved", description: "Status set to Active & Verified." });
      },
    },
  });

  const reject = useRejectLegalDocument({
    mutation: {
      onSuccess: () => {
        void qc.invalidateQueries();
        toast({ title: "Document rejected", variant: "destructive" });
      },
    },
  });

  const createDoc = useCreateLegalDocument({
    mutation: {
      onSuccess: () => {
        void qc.invalidateQueries();
        setAddDocOpen(false);
        setNewDoc(emptyInput);
        setSectionsStr("");
        setKeywordsStr("");
        toast({ title: "Document added", description: "Now in Pending Review queue." });
      },
    },
  });

  const handleApprove = (id: string) => approve.mutate({ id, data: {} });
  const handleReject = (id: string, reason: string) => reject.mutate({ id, data: { reason } });

  const handleSubmitDoc = () => {
    const sections = sectionsStr.split(",").map(s => s.trim()).filter(Boolean);
    const keywords = keywordsStr.split(",").map(k => k.trim()).filter(Boolean);
    createDoc.mutate({ data: { ...newDoc, sections, keywords } });
  };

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
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => void refetchStats()}>
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" onClick={() => setAddDocOpen(true)} className="h-8 text-xs font-semibold">
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Document
            </Button>
          </div>
        </div>
      </header>

      <AppNav />

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-8">
        <div>
          <h2 className="text-2xl font-black text-foreground mb-1">Official Tax Update Tracker</h2>
          <p className="text-sm text-muted-foreground">Review, approve, and track CBDT notifications, circulars, and legislative changes</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <StatBox label="Total Docs" value={stats?.totalDocuments ?? 0} />
          <StatBox label="Pending Review" value={stats?.pendingReview ?? 0} urgent />
          <StatBox label="Active Notifs" value={stats?.activeNotifications ?? 0} />
          <StatBox label="Active Circulars" value={stats?.activeCirculars ?? 0} />
          <StatBox label="Active Orders" value={stats?.activeOrders ?? 0} />
          <StatBox label="Acts & Finance" value={stats?.activeActs ?? 0} />
        </div>

        {/* Pending Review */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-bold text-foreground">Pending Review</h3>
            {(pendingDocs?.total ?? 0) > 0 && (
              <Badge className="bg-amber-500 text-white text-xs">{pendingDocs?.total}</Badge>
            )}
          </div>

          {(pendingDocs?.documents ?? []).length === 0 ? (
            <Card className="border-dashed shadow-sm">
              <CardContent className="py-10 text-center text-muted-foreground">
                <CheckCircle className="w-10 h-10 mx-auto mb-3 opacity-30 text-green-500" />
                <p className="text-sm font-medium">No documents pending review</p>
                <p className="text-xs mt-1">New documents added via the "Add Document" button will appear here</p>
              </CardContent>
            </Card>
          ) : (
            <Alert className="border-amber-300 bg-amber-50 dark:bg-amber-950/20 mb-4">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-xs text-amber-700 dark:text-amber-400">
                Always verify documents against their official source URLs before approving. Approving sets the status to <strong>Active & Verified</strong>.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(pendingDocs?.documents ?? []).map(doc => (
              <PendingDocCard key={doc.id} doc={doc} onApprove={handleApprove} onReject={handleReject} />
            ))}
          </div>
        </section>

        {/* Recent Updates */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BellRing className="w-5 h-5 text-primary" />
            <h3 className="text-lg font-bold text-foreground">Recent Active Documents</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(recentDocs?.documents ?? []).map(doc => (
              <Card key={doc.id} className="shadow-sm bg-card">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary" className="text-[10px]">{doc.type}</Badge>
                    <span className="text-[10px] text-muted-foreground">{doc.effectiveDate}</span>
                  </div>
                  <p className="text-sm font-semibold line-clamp-2">{doc.title}</p>
                  <p className="text-xs text-muted-foreground line-clamp-2">{doc.summary}</p>
                  {doc.sourceUrl && (
                    <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      <ExternalLink className="w-3 h-3" /> Official source
                    </a>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Official Sources to Monitor */}
        <section className="space-y-4">
          <h3 className="text-lg font-bold text-foreground">Official Sources to Monitor</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {OFFICIAL_SOURCES.map(src => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 p-4 rounded-xl border bg-card hover:bg-muted/30 hover:border-primary/30 transition-all group"
              >
                <span className="text-2xl">{src.icon}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold group-hover:text-primary transition-colors">{src.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{src.desc}</p>
                </div>
                <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
              </a>
            ))}
          </div>
        </section>
      </main>

      {/* Add Document Dialog */}
      <Dialog open={addDocOpen} onOpenChange={setAddDocOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Legal Document</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Label className="text-xs mb-1.5 block">Document Type *</Label>
                <Select value={newDoc.type} onValueChange={v => setNewDoc(p => ({ ...p, type: v as LegalDocumentType }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{DOC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs mb-1.5 block">Document Number</Label>
                <Input placeholder="e.g. CBDT Circular 2/2025" value={newDoc.docNumber ?? ""} onChange={e => setNewDoc(p => ({ ...p, docNumber: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs mb-1.5 block">Effective Date *</Label>
                <Input type="date" value={newDoc.effectiveDate} onChange={e => setNewDoc(p => ({ ...p, effectiveDate: e.target.value }))} />
              </div>
              <div className="col-span-2">
                <Label className="text-xs mb-1.5 block">Title *</Label>
                <Input placeholder="Full document title" value={newDoc.title} onChange={e => setNewDoc(p => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="col-span-2">
                <Label className="text-xs mb-1.5 block">Summary *</Label>
                <Textarea rows={3} placeholder="Brief summary of the document's impact..." value={newDoc.summary} onChange={e => setNewDoc(p => ({ ...p, summary: e.target.value }))} />
              </div>
              <div>
                <Label className="text-xs mb-1.5 block">Sections (comma-separated)</Label>
                <Input placeholder="87A, 80C, 115BAC" value={sectionsStr} onChange={e => setSectionsStr(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs mb-1.5 block">Keywords (comma-separated)</Label>
                <Input placeholder="rebate, new regime..." value={keywordsStr} onChange={e => setKeywordsStr(e.target.value)} />
              </div>
              <div className="col-span-2">
                <Label className="text-xs mb-1.5 block">Official Source URL</Label>
                <Input type="url" placeholder="https://incometaxindia.gov.in/..." value={newDoc.sourceUrl ?? ""} onChange={e => setNewDoc(p => ({ ...p, sourceUrl: e.target.value }))} />
              </div>
            </div>
            <Alert className="border-blue-300 bg-blue-50 dark:bg-blue-950/20">
              <FileText className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-xs text-blue-700 dark:text-blue-400">
                Document will be added with <strong>Pending Review</strong> status. Use the Approve/Reject controls to activate it.
              </AlertDescription>
            </Alert>
          </div>
          <DialogFooter className="mt-4">
            <Button variant="ghost" onClick={() => setAddDocOpen(false)}>Cancel</Button>
            <Button onClick={handleSubmitDoc} disabled={!newDoc.title.trim() || !newDoc.summary.trim() || createDoc.isPending}>
              {createDoc.isPending ? "Adding..." : "Add to Queue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
