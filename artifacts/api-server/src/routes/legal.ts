import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  CreateLegalDocumentBody,
  UpdateLegalDocumentBody,
  ApproveLegalDocumentBody,
  RejectLegalDocumentBody,
  ImportCalculatorDataBody,
} from "@workspace/api-zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEGAL_DOCS_PATH = path.resolve(__dirname, "../data/legal_documents.json");
const SECTION_MAP_PATH = path.resolve(__dirname, "../data/section_mappings.json");

type LegalDoc = {
  id: string; type: string; docNumber?: string; title: string;
  effectiveDate: string; expiryDate?: string | null; sections: string[];
  rules: string[]; keywords: string[]; summary: string; fullText?: string | null;
  sourceUrl?: string | null; status: string; verificationStatus: string;
  addedDate: string; approvedDate?: string | null; rejectionReason?: string | null;
  amendmentHistory: { date: string; description: string; amendedBy?: string }[];
  relatedDocIds: string[];
};
type LegalStore = { nextId: number; documents: LegalDoc[] };
type SectionStore = { mappings: unknown[] };

function readLegal(): LegalStore {
  return JSON.parse(fs.readFileSync(LEGAL_DOCS_PATH, "utf-8"));
}
function writeLegal(store: LegalStore) {
  fs.writeFileSync(LEGAL_DOCS_PATH, JSON.stringify(store, null, 2), "utf-8");
}
function readSections(): SectionStore {
  return JSON.parse(fs.readFileSync(SECTION_MAP_PATH, "utf-8"));
}

function matchesSearch(doc: LegalDoc, q: string): boolean {
  const lower = q.toLowerCase();
  return (
    doc.title.toLowerCase().includes(lower) ||
    doc.summary.toLowerCase().includes(lower) ||
    (doc.docNumber ?? "").toLowerCase().includes(lower) ||
    doc.sections.some(s => s.toLowerCase().includes(lower)) ||
    doc.rules.some(r => r.toLowerCase().includes(lower)) ||
    doc.keywords.some(k => k.toLowerCase().includes(lower))
  );
}

// ── JSON Import Field Mapper ──────────────────────────────────────────────────
function coerce(v: unknown): number {
  return typeof v === "number" ? v : typeof v === "string" ? parseFloat(v) || 0 : 0;
}
function bool(v: unknown): boolean {
  return v === true || v === "true" || v === "yes" || v === 1;
}

const FIELD_ALIASES: Record<string, string[]> = {
  "salary.basic":            ["basic_salary","basicSalary","basic","basic_pay","gross_basic"],
  "salary.hra":              ["hra","house_rent_allowance","hraReceived","hra_received"],
  "salary.lta":              ["lta","leave_travel_allowance","ltaReceived"],
  "salary.otherAllowances":  ["other_allowances","otherAllowances","special_allowance","da","dearness_allowance"],
  "salary.rentPaid":         ["rent_paid","rentPaid","rent","monthly_rent"],
  "salary.isMetro":          ["is_metro","isMetro","metro","metro_city"],
  "houseProperty.annualRentReceived":    ["annual_rent","annualRentReceived","rental_income"],
  "houseProperty.interestOnHomeLoan":    ["home_loan_interest","interestOnHomeLoan","housing_loan_interest"],
  "capitalGains.shortTermGains":         ["stcg","short_term_gains","shortTermGains","stcg_income"],
  "capitalGains.longTermGains":          ["ltcg","long_term_gains","longTermGains","ltcg_income"],
  "business.presumptiveIncome":          ["business_income","presumptiveIncome","44ad_income","business"],
  "otherSources.interestIncome":         ["interest_income","interestIncome","fd_interest","savings_interest"],
  "otherSources.dividends":              ["dividends","dividend_income"],
  "otherSources.otherIncome":            ["other_income","otherIncome","misc_income"],
  "deductions.sec80C":       ["80c","sec80c","sec_80c","deduction_80c","ppf","elss","lic_premium","nsc"],
  "deductions.sec80D":       ["80d","sec80d","sec_80d","health_insurance","mediclaim","health_premium"],
  "deductions.sec80CCD1B":   ["80ccd1b","nps","nps_contribution","sec_80ccd_1b","additional_nps"],
  "deductions.sec80G":       ["80g","sec80g","donations","charitable_donation"],
  "deductions.sec80E":       ["80e","sec80e","education_loan","edu_loan_interest"],
  "deductions.sec80TTA":     ["80tta","sec80tta","savings_interest_deduction"],
  "deductions.sec80TTB":     ["80ttb","sec80ttb","senior_savings_interest"],
  "deductions.sec80EEA":     ["80eea","sec80eea","affordable_housing_interest"],
  "deductions.sec80GG":      ["80gg","sec80gg","rent_deduction"],
};

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, flatten(v as Record<string, unknown>, key));
    } else {
      out[key.toLowerCase()] = v;
    }
  }
  return out;
}

function mapJsonToTaxInput(data: Record<string, unknown>) {
  const flat = flatten(data);
  const fieldsFound: string[] = [];
  const fieldsNotFound: string[] = [];
  const out: Record<string, Record<string, unknown>> = {
    salary: {}, houseProperty: {}, capitalGains: {},
    business: {}, otherSources: {}, deductions: {},
  };

  for (const [target, aliases] of Object.entries(FIELD_ALIASES)) {
    const [section, field] = target.split(".");
    const found = aliases.find(a => flat[a.toLowerCase()] !== undefined);
    if (found !== undefined && flat[found.toLowerCase()] !== undefined) {
      const val = flat[found.toLowerCase()];
      out[section][field] = field === "isMetro" ? bool(val) : coerce(val);
      fieldsFound.push(target);
    } else {
      fieldsNotFound.push(target);
    }
  }

  return { taxInput: out, fieldsFound, fieldsNotFound };
}

const router = Router();

// ── Dashboard ─────────────────────────────────────────────────────────────────
router.get("/legal/dashboard", (req, res): void => {
  try {
    const store = readLegal();
    const docs = store.documents;
    const active = docs.filter(d => d.status === "Active");
    const pending = docs.filter(d => d.status === "PendingReview");
    const recent30 = docs
      .filter(d => d.approvedDate)
      .sort((a, b) => (b.approvedDate ?? "").localeCompare(a.approvedDate ?? ""))
      .slice(0, 5);

    res.json({
      totalDocuments: docs.length,
      activeNotifications: active.filter(d => d.type === "Notification").length,
      activeCirculars: active.filter(d => d.type === "Circular").length,
      activeOrders: active.filter(d => d.type === "Order").length,
      activeActs: active.filter(d => d.type === "Act" || d.type === "FinanceAct").length,
      pendingReview: pending.length,
      recentAmendments: docs.filter(d => d.type === "Amendment" && d.status === "Active").length,
      lastUpdated: docs.reduce((best, d) => (d.addedDate > best ? d.addedDate : best), ""),
      recentDocuments: recent30,
      officialSources: [
        { name: "Income Tax India Portal", url: "https://incometaxindia.gov.in", description: "Official ITD portal for acts, rules, notifications, and e-filing" },
        { name: "CBDT Official Website", url: "https://www.cbdt.gov.in", description: "Central Board of Direct Taxes — circulars, orders, notifications" },
        { name: "Department of Revenue", url: "https://dor.gov.in", description: "Ministry of Finance — revenue policy and tax legislation" },
        { name: "e-Gazette of India", url: "https://egazette.gov.in", description: "Official gazette for enacted legislation and notifications" },
        { name: "Income Tax e-Filing Portal", url: "https://eportal.incometax.gov.in", description: "File ITR, view AIS, check refund status" },
      ],
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get legal dashboard");
    res.status(500).json({ error: "Failed to get dashboard" });
  }
});

// ── Search (before /:id to avoid path clash) ──────────────────────────────────
router.get("/legal/documents/search", (req, res): void => {
  try {
    const store = readLegal();
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const section = typeof req.query.section === "string" ? req.query.section.trim() : "";
    const rule = typeof req.query.rule === "string" ? req.query.rule.trim() : "";
    const type = typeof req.query.type === "string" ? req.query.type : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";

    let docs = store.documents;
    if (q) docs = docs.filter(d => matchesSearch(d, q));
    if (section) docs = docs.filter(d => d.sections.some(s => s.toLowerCase().includes(section.toLowerCase())));
    if (rule) docs = docs.filter(d => d.rules.some(r => r.toLowerCase().includes(rule.toLowerCase())));
    if (type) docs = docs.filter(d => d.type === type);
    if (status) docs = docs.filter(d => d.status === status);

    res.json({ documents: docs, total: docs.length, query: q || section || rule });
  } catch (err) {
    req.log.error({ err }, "Legal search failed");
    res.status(500).json({ error: "Search failed" });
  }
});

// ── List Documents ────────────────────────────────────────────────────────────
router.get("/legal/documents", (req, res): void => {
  try {
    const store = readLegal();
    let docs = store.documents;
    const type = typeof req.query.type === "string" ? req.query.type : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const verStatus = typeof req.query.verificationStatus === "string" ? req.query.verificationStatus : "";
    const page = Math.max(1, parseInt(String(req.query.page ?? "1")));
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit ?? "20"))));

    if (type) docs = docs.filter(d => d.type === type);
    if (status) docs = docs.filter(d => d.status === status);
    if (verStatus) docs = docs.filter(d => d.verificationStatus === verStatus);

    const total = docs.length;
    const paginated = docs.slice((page - 1) * limit, page * limit);
    res.json({ documents: paginated, total, page, limit });
  } catch (err) {
    req.log.error({ err }, "Failed to list legal documents");
    res.status(500).json({ error: "Failed to list documents" });
  }
});

// ── Create Document ───────────────────────────────────────────────────────────
router.post("/legal/documents", (req, res): void => {
  const parsed = CreateLegalDocumentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues }); return; }
  try {
    const store = readLegal();
    const newDoc: LegalDoc = {
      id: `DOC-${String(store.nextId).padStart(3, "0")}`,
      ...parsed.data,
      sections: parsed.data.sections ?? [],
      rules: parsed.data.rules ?? [],
      keywords: parsed.data.keywords ?? [],
      relatedDocIds: parsed.data.relatedDocIds ?? [],
      status: "PendingReview",
      verificationStatus: "VerificationRequired",
      addedDate: new Date().toISOString().slice(0, 10),
      approvedDate: null,
      rejectionReason: null,
      amendmentHistory: [],
    };
    store.documents.push(newDoc);
    store.nextId += 1;
    writeLegal(store);
    res.status(201).json(newDoc);
  } catch (err) {
    req.log.error({ err }, "Failed to create legal document");
    res.status(500).json({ error: "Failed to create document" });
  }
});

// ── Get Single Document ────────────────────────────────────────────────────────
router.get("/legal/documents/:id", (req, res): void => {
  try {
    const store = readLegal();
    const doc = store.documents.find(d => d.id === req.params.id);
    if (!doc) { res.status(404).json({ error: "Document not found" }); return; }
    res.json(doc);
  } catch (err) {
    req.log.error({ err }, "Failed to get legal document");
    res.status(500).json({ error: "Failed to get document" });
  }
});

// ── Update Document ───────────────────────────────────────────────────────────
router.put("/legal/documents/:id", (req, res): void => {
  const parsed = UpdateLegalDocumentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues }); return; }
  try {
    const store = readLegal();
    const idx = store.documents.findIndex(d => d.id === req.params.id);
    if (idx === -1) { res.status(404).json({ error: "Document not found" }); return; }
    const existing = store.documents[idx];
    existing.amendmentHistory.push({ date: new Date().toISOString().slice(0, 10), description: "Document updated", amendedBy: "user" });
    store.documents[idx] = { ...existing, ...parsed.data, id: existing.id, status: existing.status, addedDate: existing.addedDate, amendmentHistory: existing.amendmentHistory };
    writeLegal(store);
    res.json(store.documents[idx]);
  } catch (err) {
    req.log.error({ err }, "Failed to update legal document");
    res.status(500).json({ error: "Failed to update document" });
  }
});

// ── Approve ───────────────────────────────────────────────────────────────────
router.post("/legal/documents/:id/approve", (req, res): void => {
  const parsed = ApproveLegalDocumentBody.safeParse(req.body ?? {});
  try {
    const store = readLegal();
    const idx = store.documents.findIndex(d => d.id === req.params.id);
    if (idx === -1) { res.status(404).json({ error: "Document not found" }); return; }
    const doc = store.documents[idx];
    doc.status = "Active";
    doc.verificationStatus = "Verified";
    doc.approvedDate = new Date().toISOString().slice(0, 10);
    doc.rejectionReason = null;
    if (parsed.success && parsed.data.notes) {
      doc.amendmentHistory.push({ date: doc.approvedDate, description: `Approved: ${parsed.data.notes}`, amendedBy: "reviewer" });
    } else {
      doc.amendmentHistory.push({ date: doc.approvedDate, description: "Approved and activated", amendedBy: "reviewer" });
    }
    writeLegal(store);
    res.json(doc);
  } catch (err) {
    req.log.error({ err }, "Failed to approve document");
    res.status(500).json({ error: "Failed to approve document" });
  }
});

// ── Reject ────────────────────────────────────────────────────────────────────
router.post("/legal/documents/:id/reject", (req, res): void => {
  const parsed = RejectLegalDocumentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues }); return; }
  try {
    const store = readLegal();
    const idx = store.documents.findIndex(d => d.id === req.params.id);
    if (idx === -1) { res.status(404).json({ error: "Document not found" }); return; }
    const doc = store.documents[idx];
    doc.status = "Rejected";
    doc.rejectionReason = parsed.data.reason;
    const date = new Date().toISOString().slice(0, 10);
    doc.amendmentHistory.push({ date, description: `Rejected: ${parsed.data.reason}`, amendedBy: "reviewer" });
    writeLegal(store);
    res.json(doc);
  } catch (err) {
    req.log.error({ err }, "Failed to reject document");
    res.status(500).json({ error: "Failed to reject document" });
  }
});

// ── Section Mappings ──────────────────────────────────────────────────────────
router.get("/legal/sections", (req, res): void => {
  try {
    const store = readSections();
    let mappings = store.mappings as Array<Record<string, unknown>>;
    const search = typeof req.query.search === "string" ? req.query.search.toLowerCase() : "";
    const mappingStatus = typeof req.query.mappingStatus === "string" ? req.query.mappingStatus : "";
    if (search) {
      mappings = mappings.filter(m =>
        String(m.act1961Section ?? "").toLowerCase().includes(search) ||
        String(m.heading1961 ?? "").toLowerCase().includes(search) ||
        String(m.heading2025 ?? "").toLowerCase().includes(search) ||
        String(m.notes ?? "").toLowerCase().includes(search)
      );
    }
    if (mappingStatus) {
      mappings = mappings.filter(m => m.mappingStatus === mappingStatus);
    }
    res.json({ mappings, total: mappings.length });
  } catch (err) {
    req.log.error({ err }, "Failed to get section mappings");
    res.status(500).json({ error: "Failed to get section mappings" });
  }
});

router.get("/legal/sections/:act1961Section", (req, res): void => {
  try {
    const store = readSections();
    const mapping = (store.mappings as Array<Record<string, unknown>>).find(
      m => String(m.act1961Section ?? "").toLowerCase() === req.params.act1961Section.toLowerCase()
    );
    if (!mapping) { res.status(404).json({ error: "Section mapping not found" }); return; }
    res.json(mapping);
  } catch (err) {
    req.log.error({ err }, "Failed to get section mapping");
    res.status(500).json({ error: "Failed to get section mapping" });
  }
});

// ── Import ────────────────────────────────────────────────────────────────────
router.post("/legal/import", (req, res): void => {
  const parsed = ImportCalculatorDataBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues }); return; }
  try {
    const { fileContent, fileType, fileName } = parsed.data;

    if (fileType === "excel") {
      res.json({
        success: false,
        taxInput: null,
        fieldsFound: [],
        fieldsNotFound: [],
        warnings: ["Excel parsing is handled client-side. Use the browser-based Excel importer."],
        rawText: "",
      });
      return;
    }

    if (fileType === "pdf") {
      const buf = Buffer.from(fileContent, "base64");
      const rawText = buf.toString("utf-8").replace(/[^\x20-\x7E\n]/g, " ").replace(/\s+/g, " ").trim();
      res.json({
        success: false,
        taxInput: null,
        fieldsFound: [],
        fieldsNotFound: [],
        warnings: ["PDF parsing requires OCR which is not available server-side. Please export your data as JSON or Excel and re-import."],
        rawText: rawText.slice(0, 2000),
      });
      return;
    }

    // JSON
    const rawStr = Buffer.from(fileContent, "base64").toString("utf-8");
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(rawStr);
    } catch {
      res.status(400).json({ success: false, taxInput: null, fieldsFound: [], fieldsNotFound: [], warnings: [`Invalid JSON in file "${fileName}"`], rawText: rawStr.slice(0, 500) });
      return;
    }

    const { taxInput, fieldsFound, fieldsNotFound } = mapJsonToTaxInput(data);
    const warnings: string[] = [];
    if (fieldsFound.length === 0) {
      warnings.push("No recognisable fields found. Ensure keys match standard names (e.g. basic_salary, hra, sec80c).");
    }
    res.json({
      success: fieldsFound.length > 0,
      taxInput: { ...taxInput, salary: taxInput.salary ?? {}, houseProperty: taxInput.houseProperty ?? {}, capitalGains: taxInput.capitalGains ?? {}, business: taxInput.business ?? {}, otherSources: taxInput.otherSources ?? {}, deductions: taxInput.deductions ?? {} },
      fieldsFound,
      fieldsNotFound: fieldsNotFound.slice(0, 10),
      warnings,
      rawText: rawStr.slice(0, 1000),
    });
  } catch (err) {
    req.log.error({ err }, "Import failed");
    res.status(500).json({ error: "Import failed" });
  }
});

export default router;
