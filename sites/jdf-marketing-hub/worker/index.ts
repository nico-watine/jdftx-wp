import app from "vinext/server/fetch-handler";

type Env = { DB?: D1Database };

async function handleApi(request: Request, env: Env): Promise<Response> {
  const userId = request.headers.get("oai-authenticated-user-id");
  if (!userId) return Response.json({ error: "Authentication required" }, { status: 401, headers: { "cache-control": "no-store" } });
  if (!env.DB) return Response.json({ error: "Persistent database is unavailable" }, { status: 503 });
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS marketing_hub_state (user_id TEXT PRIMARY KEY, data_json TEXT NOT NULL, updated_at TEXT NOT NULL)").run();
  if (request.method === "GET") {
    const row = await env.DB.prepare("SELECT data_json FROM marketing_hub_state WHERE user_id = ?").bind(userId).first<{ data_json: string }>();
    return new Response(row?.data_json ?? JSON.stringify({ campaigns: [], links: [], notes: "", reference: "" }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, POST" } });
  const body = await request.text();
  if (body.length > 1_000_000) return Response.json({ error: "Workspace data is too large" }, { status: 413 });
  let data: unknown;
  try { data = JSON.parse(body); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!data || typeof data !== "object" || !Array.isArray((data as any).campaigns) || !Array.isArray((data as any).links) || typeof (data as any).notes !== "string" || typeof (data as any).reference !== "string") return Response.json({ error: "Invalid workspace data" }, { status: 400 });
  await env.DB.prepare("INSERT INTO marketing_hub_state (user_id, data_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data_json=excluded.data_json, updated_at=excluded.updated_at").bind(userId, JSON.stringify(data), new Date().toISOString()).run();
  return Response.json({ saved: true }, { headers: { "cache-control": "no-store" } });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (url.pathname === "/api/state") return handleApi(request, env);
    return app.fetch(request, env, ctx);
  },
};
