---
name: Tax rules store structure
description: How tax_rules.json is structured and how routes read year-specific rules
---

The `artifacts/api-server/data/tax_rules.json` file uses a multi-year store:
```json
{ "latestYear": "2025-26", "years": { "2023-24": {...}, "2024-25": {...}, "2025-26": {...} } }
```

**Why:** Supports Amendment Impact Analyzer (compare two fiscal years) and multi-year trend view without duplicating data files.

**How to apply:**
- `GET /api/tax/rules?year=2024-25` → returns `store.years["2024-25"]`
- `GET /api/tax/rules/years` → returns `{ years: [...], latest }`
- `POST /api/tax/calculate` body may include `fiscalYear: "2024-25"` to pick year
- If year is omitted, defaults to `store.latestYear`
- `PUT /api/tax/rules` merges into the specified year (or latestYear if not given)
