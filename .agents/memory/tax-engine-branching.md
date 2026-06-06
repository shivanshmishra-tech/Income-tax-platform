---
name: Tax engine entity branching
description: How taxEngine.ts handles different taxpayer types (Individual/HUF vs Firm/LLP vs BodyCorporate)
---

`calculateTax()` in `taxEngine.ts` branches early on taxpayer type:

1. **Firm / LLP**: calls `computeFlatRateTax(income, 0.30, 0.12, cessRate)` — 30% flat, 12% surcharge if income > ₹1Cr, no regime comparison (old === new).
2. **BodyCorporate**: uses `bodyCorporateRateIndex` from TaxInput to pick from `rules.bodyCorporateRates[]` — rates: 15% / 22% / 25% / 30%.
3. **Individual / HUF**: full slab engine with age-based slab selection (BelowSixty / SeniorCitizen / SuperSenior), HRA exemption, Chapter VI-A deductions, marginal relief, rebate 87A, health score.

**Why:** Flat-rate entities have no Old/New regime concept; their result sets `oldRegime === newRegime`, `savings: 0`.

**How to apply:** When adding new taxpayer types, add a new branch before the Individual/HUF slab path.
