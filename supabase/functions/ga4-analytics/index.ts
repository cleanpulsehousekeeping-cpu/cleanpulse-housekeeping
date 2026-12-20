// CleanPulse GA4 Analytics proxy. Keep service-account credentials in Supabase secrets only.
// Deployment workflow pinned to a fixed Supabase CLI version.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const b64url = (value: Uint8Array | string) => {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  bytes.forEach((b) => binary += String.fromCharCode(b));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function googleAccessToken(serviceAccount: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + "." + claim;
  const pem = serviceAccount.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8", binary,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + "." + b64url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error_description || data.error || "Google authorization failed");
  return data.access_token as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  try {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in as admin first." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || userData.user?.app_metadata?.role !== "admin") {
      return json({ error: "Admin access required." }, 403);
    }

    const propertyId = Deno.env.get("GA4_PROPERTY_ID");
    const serviceJson = Deno.env.get("GA4_SERVICE_ACCOUNT_JSON");
    if (!propertyId || !serviceJson) {
      return json({ error: "GA4 is not connected yet. Add GA4_PROPERTY_ID and GA4_SERVICE_ACCOUNT_JSON to Supabase function secrets." }, 503);
    }
    const body = await req.json().catch(() => ({}));
    const range = body.range === "30days" ? "30daysAgo" : "7daysAgo";
    const accessToken = await googleAccessToken(JSON.parse(serviceJson));

    const runReport = async (payload: unknown) => {
      const response = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`, {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Google Analytics report failed");
      return data;
    };

    const [summary, pages] = await Promise.all([
      runReport({
        dateRanges: [{ startDate: range, endDate: "today" }],
        metrics: [{ name: "activeUsers" }, { name: "sessions" }, { name: "screenPageViews" }],
      }),
      runReport({
        dateRanges: [{ startDate: range, endDate: "today" }],
        dimensions: [{ name: "pagePath" }],
        metrics: [{ name: "screenPageViews" }],
        orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
        limit: 5,
      }),
    ]);
    const values = summary.rows?.[0]?.metricValues || [];
    return json({
      range: body.range === "30days" ? "30days" : "7days",
      activeUsers: Number(values[0]?.value || 0),
      sessions: Number(values[1]?.value || 0),
      pageViews: Number(values[2]?.value || 0),
      topPages: (pages.rows || []).map((row: any) => ({
        path: row.dimensionValues?.[0]?.value || "/",
        views: Number(row.metricValues?.[0]?.value || 0),
      })),
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("ga4-analytics:", error);
    return json({ error: error instanceof Error ? error.message : "Analytics request failed" }, 500);
  }
});
