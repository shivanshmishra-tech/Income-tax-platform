import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GetTaxRulesResponse, UpdateTaxRulesBody, CalculateTaxBody } from "@workspace/api-zod";
import { calculateTax } from "../lib/taxEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TAX_RULES_PATH = path.resolve(__dirname, "../data/tax_rules.json");

function readTaxRules() {
  const raw = fs.readFileSync(TAX_RULES_PATH, "utf-8");
  return JSON.parse(raw);
}

const router = Router();

router.get("/tax/rules", (req, res) => {
  try {
    const rules = readTaxRules();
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
    const current = readTaxRules();
    const updated = { ...current, ...parsed.data };
    fs.writeFileSync(TAX_RULES_PATH, JSON.stringify(updated, null, 2), "utf-8");
    res.json(updated);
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
    const rules = readTaxRules();
    const result = calculateTax(parsed.data, rules);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Tax calculation failed");
    res.status(500).json({ error: "Tax calculation failed" });
  }
});

export default router;
