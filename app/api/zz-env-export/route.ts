// TEMPORARY: one-off export of runtime env vars for the Cloudflare migration. Delete this branch after use.
export const dynamic = "force-dynamic";
const T = "n8fie2e3aoFHZuG_-dg-9vQEjayjdhBs";
const SKIP = /^(VERCEL|NOW_|AWS_|LAMBDA_|NODE_|PATH$|PWD$|HOME$|LANG$|TZ$|SHLVL$|_$|HOSTNAME$|NEXT_RUNTIME$|NEXT_DEPLOYMENT_ID$|__NEXT|OLDPWD$|LD_LIBRARY_PATH$|UV_THREADPOOL_SIZE$|TURBO|NX_|CI$)/;
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("t") !== T) return new Response("Not found", { status: 404 });
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (!SKIP.test(k) && v !== undefined) out[k] = v;
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
