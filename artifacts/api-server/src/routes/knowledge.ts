import { Router } from "express";
import { UploadKnowledgeDocumentBody } from "@workspace/api-zod";

const router = Router();

const MOCK_CBDT_KEYWORDS: Record<string, string> = {
  "surcharge": "Detected surcharge rate reference",
  "rebate": "Detected Section 87A rebate reference",
  "standard deduction": "Detected standard deduction amendment",
  "80c": "Detected Section 80C limit mention",
  "80d": "Detected Section 80D limit mention",
  "cess": "Detected Health & Education Cess reference",
  "capital gain": "Detected Capital Gains tax provision",
  "nps": "Detected NPS / 80CCD reference",
  "hra": "Detected HRA exemption provision",
};

function extractKeywordMatches(text: string): string[] {
  const lower = text.toLowerCase();
  return Object.entries(MOCK_CBDT_KEYWORDS)
    .filter(([keyword]) => lower.includes(keyword))
    .map(([, label]) => label);
}

router.post("/knowledge/upload", (req, res): void => {
  const parsed = UploadKnowledgeDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues });
    return;
  }

  const { fileName, fileContent, fileType } = parsed.data;

  let rawText = "";
  try {
    if (fileType === "txt") {
      rawText = Buffer.from(fileContent, "base64").toString("utf-8");
    } else {
      rawText = `[PDF content from ${fileName} — text extraction simulated for demo]`;
    }
  } catch {
    rawText = `[Could not decode file content from ${fileName}]`;
  }

  const matches = extractKeywordMatches(rawText);

  const parsedSummary =
    matches.length > 0
      ? `Document "${fileName}" analyzed. Found ${matches.length} relevant tax provision(s):\n• ${matches.join("\n• ")}\n\nThis is a simulated parse. In a production system, an AI model would extract structured amendments and map them to tax_rules.json fields.`
      : `Document "${fileName}" analyzed. No directly mapped tax rule keywords found. The document may contain narrative guidance. Please review manually before merging.`;

  const suggestedUpdates = {
    fiscalYear: "2024-25",
    assessmentYear: "2025-26",
  };

  res.json({
    fileName,
    parsedSummary,
    rawText: rawText.substring(0, 2000),
    suggestedUpdates,
  });
});

export default router;
