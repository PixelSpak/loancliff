import fs from "node:fs";
import path from "node:path";
import { computeGap } from "@/lib/calc";
import { caps, programs, schools } from "@/lib/data";
import { renderGapReportPdf } from "@/lib/pdf";
import type { ProgramType } from "@/lib/types";

// Cloudflare Workers cannot run react-pdf (its layout engine compiles WebAssembly
// at runtime), so every report is rendered once at build time and served from
// static assets by /api/email-report.
const outDir = path.join(process.cwd(), "public", "reports");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

async function main() {
let count = 0;
for (const school of Object.values(schools)) {
  for (const programType of Object.keys(programs) as ProgramType[]) {
    const result = computeGap({ schoolId: school.id, programType, startYear: 2026 }, schools, programs, caps);
    if (result.kind !== "ok") continue;
    fs.writeFileSync(path.join(outDir, `${school.id}-${programType}.pdf`), await renderGapReportPdf(result));
    count++;
  }
}
console.log(`Generated ${count} gap report PDFs in public/reports`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
