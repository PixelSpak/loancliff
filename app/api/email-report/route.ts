import { NextResponse } from "next/server";
import { computeGap } from "@/lib/calc";
import { caps, programs, schools } from "@/lib/data";
import { sendGapReportEmail, upsertBrevoContact } from "@/lib/brevo";
import { checkRateLimit } from "@/lib/rate-limit";
import type { CalcSuccess, ProgramType } from "@/lib/types";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROGRAM_TYPES = new Set(Object.keys(programs));

interface EmailReportRequest {
  email: string;
  schoolId: string;
  programType: ProgramType;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseRequest(value: unknown): EmailReportRequest | null {
  if (!isObject(value)) return null;

  const email = value.email;
  const schoolId = value.schoolId;
  const programType = value.programType;

  if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) return null;
  if (typeof schoolId !== "string" || !schools[schoolId]) return null;
  if (typeof programType !== "string" || !PROGRAM_TYPES.has(programType)) return null;

  return {
    email: email.trim().toLowerCase(),
    schoolId,
    programType: programType as ProgramType,
  };
}

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://loancliff.com").replace(/\/$/, "");
}

async function loadReportPdf(request: Request, result: CalcSuccess, schoolId: string, programType: ProgramType) {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = getCloudflareContext();
    const res = await env.ASSETS?.fetch(new URL(`/reports/${schoolId}-${programType}.pdf`, request.url));
    if (res?.ok) return Buffer.from(await res.arrayBuffer());
  } catch {
    // Not running on Cloudflare (local next dev): render on the fly below.
  }
  const { renderGapReportPdf } = await import("@/lib/pdf");
  return renderGapReportPdf(result);
}

function filenameFor(schoolId: string, programType: ProgramType) {
  return `loan-cliff-${schoolId}-${programType}-gap-report.pdf`;
}

export async function POST(request: Request) {
  try {
    const ip =
      (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
      "unknown";

    if (!checkRateLimit(ip, 5, 60_000)) {
      return NextResponse.json(
        { ok: false, error: "Too many requests. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const input = parseRequest(await request.json());

    if (!input) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid email address." },
        { status: 400 }
      );
    }

    const result = computeGap(
      { schoolId: input.schoolId, programType: input.programType, startYear: 2026 },
      schools,
      programs,
      caps
    );

    if (result.kind !== "ok") {
      return NextResponse.json(
        { ok: false, error: "We could not generate a report for that school and program." },
        { status: 404 }
      );
    }

    const resultUrl = `${siteUrl()}/cliff/${input.schoolId}/${input.programType}`;
    const pdf = await loadReportPdf(request, result, input.schoolId, input.programType);
    const pdfBase64 = pdf.toString("base64");

    await sendGapReportEmail({
      email: input.email,
      result,
      resultUrl,
      pdfBase64,
      filename: filenameFor(input.schoolId, input.programType),
    });

    await upsertBrevoContact({
      email: input.email,
      result,
      resultUrl,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "We could not send the report right now. Please try again." },
      { status: 500 }
    );
  }
}
