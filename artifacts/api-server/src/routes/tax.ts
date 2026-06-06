import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { UpdateTaxRulesBody, CalculateTaxBody } from "@workspace/api-zod";
import { calculateTax } from "../lib/taxEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TAX_RULES_PATH = path.resolve(__dirname, "../data/tax_rules.json");

type TaxRulesStore = {
  latestYear: string;
  years: Record<string, unknown>;
};

function readStore(): TaxRulesStore {
  const raw = fs.readFileSync(TAX_RULES_PATH, "utf-8");
  return JSON.parse(raw);
}

function getYearRules(store: TaxRulesStore, year?: string) {
  const key = year ?? store.latestYear;
  const rules = store.years[key];
  if (!rules) throw new Error(`Fiscal year ${key} not found in tax rules store`);
  return rules;
}

const router = Router();

router.get("/tax/rules/years", (req, res): void => {
  try {
    const store = readStore();
    res.json({ years: Object.keys(store.years).sort(), latest: store.latestYear });
  } catch (err) {
    req.log.error({ err }, "Failed to get fiscal years");
    res.status(500).json({ error: "Failed to get fiscal years" });
  }
});

router.get("/tax/rules", (req, res): void => {
  try {
    const store = readStore();
    const year = typeof req.query.year === "string" ? req.query.year : undefined;
    const rules = getYearRules(store, year);
    res.json(rules);
  } catch (err) {
    req.log.error({ err }, "Failed to read tax rules");
    res.status(500).json({ error: "Failed to read tax rules" });
  }
});

router.put("/tax/rules", (req, res): void => {
  const parsed = UpdateTaxRulesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  try {
    const store = readStore();
    const year = parsed.data.fiscalYear ?? store.latestYear;
    store.years[year] = { ...(store.years[year] ?? {}), ...parsed.data };
    if (!store.years[year]) store.latestYear = year;
    fs.writeFileSync(TAX_RULES_PATH, JSON.stringify(store, null, 2), "utf-8");
    res.json(store.years[year]);
  } catch (err) {
    req.log.error({ err }, "Failed to update tax rules");
    res.status(500).json({ error: "Failed to update tax rules" });
  }
});

router.post("/tax/calculate", (req, res): void => {
  const parsed = CalculateTaxBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }
  try {
    const store = readStore();
    const year = parsed.data.fiscalYear ?? store.latestYear;
    const rules = getYearRules(store, year) as Parameters<typeof calculateTax>[1];
    const result = calculateTax(parsed.data, rules);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Tax calculation failed");
    res.status(500).json({ error: "Tax calculation failed" });
  }
});

export default router;
