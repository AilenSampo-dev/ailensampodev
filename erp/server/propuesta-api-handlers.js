import { requireAuth } from "./auth.js";
import { enviarPropuestaAlCliente, obtenerPropuestaPublica, responderPropuestaPublica } from "./propuesta-publico.js";

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function json(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

export async function handlePropuestaEnviar(req, res, env = process.env) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  if (!requireAuth(req, res, env)) return;
  try {
    const body = await readJsonBody(req);
    json(res, 200, await enviarPropuestaAlCliente(body, env));
  } catch (e) {
    json(res, e.status || 500, { error: e.message || "Error interno" });
  }
}

export async function handlePropuestaPublico(req, res, env = process.env) {
  try {
    if (req.method === "GET") {
      const qs = new URL(req.url, "http://localhost").searchParams;
      const token = qs.get("token");
      if (!token) return json(res, 400, { error: "Token requerido." });
      return json(res, 200, await obtenerPropuestaPublica(token, env, { vistaPrevia: qs.has("vista-previa") }));
    }
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      return json(res, 200, await responderPropuestaPublica(body, req, env));
    }
    json(res, 405, { error: "Method not allowed" });
  } catch (e) {
    json(res, e.status || 500, { error: e.message || "Error interno" });
  }
}
