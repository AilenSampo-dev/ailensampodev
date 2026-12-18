import crypto from "crypto";
import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import path from "path";
import { authFromRequest, passwordRequired, verifyToken } from "./auth.js";
import { normalizeSupabaseUrl } from "./supabase-erp.js";

// Agenda 2027 compartida por link (mismo esquema que el Calendario).
// - Ailén (sesión del ERP) edita la agenda, crea/desactiva links y resuelve comentarios.
// - Cada persona con su link ve la agenda (solo lectura) y comenta por semana.
// - La página vive en server/agenda/agenda-2027.html y solo sale por /api/agenda/page, con sesión o link válido.
// - Estado, links y comentarios: tablas agenda_estado / agenda_accesos / agenda_comentarios (supabase/agenda.sql).

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "agenda");
const ESTADO_ID = "agenda-2027";
const MAX_COMENTARIO = 1000;
const MAX_ESTADO = 400_000;
const ADMIN_AUTOR = "Ailén";
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
// Qué se comenta: un bloque de la semana tipo (b:<escuela|verano>:<id>) o un mes (m:<0-11>). Se guarda en la columna "semana".
const SEMANA_RE = /^(b:(escuela|verano):[A-Za-z0-9_-]{1,40}|m:\d{1,2})$/;

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      try { resolve(JSON.parse(body || "{}")); } catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

function isAdmin(req, env) {
  if (!passwordRequired(env)) return true; // ERP sin contraseña (solo local)
  return Boolean(verifyToken(authFromRequest(req), env));
}

function viewerToken(req) {
  const h = String(req.headers?.["x-agenda-token"] || "").trim();
  if (TOKEN_RE.test(h)) return h;
  const t = new URL(req.url, "http://x").searchParams.get("t") || "";
  return TOKEN_RE.test(t) ? t : "";
}

function db(env) {
  const url = normalizeSupabaseUrl(env.SUPABASE_URL);
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!url || !key) {
    const err = new Error("Falta configurar Supabase (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
    err.status = 503;
    throw err;
  }
  return async (pathAndQuery, { method = "GET", body, prefer } = {}) => {
    const res = await fetch(`${url}/rest/v1/${pathAndQuery}`, {
      method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      const err = new Error(
        /agenda_/.test(text) && /does not exist|not find/i.test(text)
          ? "Faltan las tablas de la agenda: corré erp/supabase/agenda.sql en Supabase."
          : `Supabase ${res.status}: ${text.slice(0, 200)}`,
      );
      err.status = 502;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  };
}

/** Quién pide: { admin: true } | { token, nombre } | null */
async function whoIs(req, env, q) {
  const token = viewerToken(req);
  if (!token && isAdmin(req, env)) return { admin: true };
  if (!token) return null;
  const rows = await q(`agenda_accesos?token=eq.${encodeURIComponent(token)}&activo=eq.true&select=token,nombre`);
  return rows?.[0] || null;
}

const hits = new Map();
function rateLimited(key, limit = 30, windowMs = 60 * 60 * 1000) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > limit;
}

function handleError(res, error) {
  console.error("[agenda]", error.message);
  send(res, error.status || 500, { error: error.status ? error.message : "Error del servidor." });
}

function paginaError(res, status, texto) {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(`<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agenda</title><body style="font:17px/1.5 system-ui,sans-serif;padding:48px 20px;text-align:center;color:#0d0d0d">${texto}</body></html>`);
}

// ── GET /api/agenda/page (?t=<link> para quien tiene link; sesión para Ailén) ──
export async function handleAgendaPage(req, res, env = process.env) {
  if (req.method !== "GET") return send(res, 405, { error: "Método no permitido." });
  try {
    const q = db(env);
    const who = await whoIs(req, env, q);
    if (!who) return paginaError(res, 401, "Este link no es válido o fue desactivado.");
    const html = await readFile(path.join(DIR, "agenda-2027.html"), "utf8");
    const ctx = who.admin
      ? { mode: "admin", token: authFromRequest(req) || "" }
      : { mode: "viewer", token: who.token, nombre: who.nombre };
    const json = JSON.stringify(ctx).replace(/</g, "\\u003c");
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    res.end(html.replace("window.AGENDA_CTX=null;", `window.AGENDA_CTX=${json};`));
  } catch (error) {
    console.error("[agenda]", error.message);
    paginaError(res, error.status || 500, "No se pudo abrir la agenda. Probá en un rato.");
  }
}

// ── /api/agenda/data ── GET: estado + comentarios visibles · PUT {data}: guarda (solo Ailén)
export async function handleAgendaData(req, res, env = process.env) {
  try {
    const q = db(env);
    if (req.method === "PUT") {
      if (!isAdmin(req, env) || viewerToken(req)) return send(res, 401, { error: "Sesión inválida o expirada." });
      const body = await readJsonBody(req);
      const data = body.data;
      if (!data || typeof data !== "object" || !Array.isArray(data.blocks)) return send(res, 400, { error: "Agenda inválida." });
      if (JSON.stringify(data).length > MAX_ESTADO) return send(res, 413, { error: "La agenda es demasiado grande." });
      await q("agenda_estado?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: { id: ESTADO_ID, data, updated_at: new Date().toISOString() },
      });
      return send(res, 200, { ok: true });
    }
    if (req.method !== "GET") return send(res, 405, { error: "Método no permitido." });
    const who = await whoIs(req, env, q);
    if (!who) return send(res, 401, { error: "Este link no es válido o fue desactivado." });
    const [estado] = await q(`agenda_estado?id=eq.${ESTADO_ID}&select=data,updated_at`);
    const filtro = who.admin
      ? "agenda_comentarios?select=id,semana,autor,texto,resuelto,created_at,token&order=created_at.asc"
      : `agenda_comentarios?select=id,semana,autor,texto,resuelto,created_at&or=(token.eq.${encodeURIComponent(who.token)},token.is.null)&order=created_at.asc`;
    const comentarios = await q(filtro);
    if (!who.admin) {
      q(`agenda_accesos?token=eq.${encodeURIComponent(who.token)}`, {
        method: "PATCH",
        body: { ultimo_acceso: new Date().toISOString() },
      }).catch(() => {});
    }
    send(res, 200, {
      data: estado?.data || null,
      updated_at: estado?.updated_at || null,
      comentarios,
      viewer: who.admin ? { admin: true, nombre: ADMIN_AUTOR } : { nombre: who.nombre },
    });
  } catch (error) {
    handleError(res, error);
  }
}

// ── /api/agenda/comentarios ── POST {semana, texto} · PATCH {id, resuelto} (solo Ailén)
export async function handleAgendaComentarios(req, res, env = process.env) {
  try {
    const q = db(env);
    if (req.method === "PATCH") {
      if (!isAdmin(req, env) || viewerToken(req)) return send(res, 401, { error: "Sesión inválida o expirada." });
      const body = await readJsonBody(req);
      const id = Number(body.id);
      if (!Number.isInteger(id)) return send(res, 400, { error: "Comentario inválido." });
      await q(`agenda_comentarios?id=eq.${id}`, { method: "PATCH", body: { resuelto: Boolean(body.resuelto) } });
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST") {
      const who = await whoIs(req, env, q);
      if (!who) return send(res, 401, { error: "Este link no es válido o fue desactivado." });
      const body = await readJsonBody(req);
      const semana = String(body.semana || "").trim();
      const texto = String(body.texto || "").replace(/<[^>]*>/g, "").trim().slice(0, MAX_COMENTARIO);
      if (!SEMANA_RE.test(semana)) return send(res, 400, { error: "Bloque inválido." });
      if (!texto) return send(res, 400, { error: "Escribí un comentario." });
      if (!who.admin && rateLimited(who.token)) return send(res, 429, { error: "Demasiados comentarios seguidos. Probá en un rato." });
      const [row] = await q("agenda_comentarios", {
        method: "POST",
        prefer: "return=representation",
        body: { semana, token: who.admin ? null : who.token, autor: who.admin ? ADMIN_AUTOR : who.nombre, texto },
      });
      return send(res, 201, { comentario: { id: row.id, semana: row.semana, autor: row.autor, texto: row.texto, resuelto: row.resuelto, created_at: row.created_at, token: row.token } });
    }
    send(res, 405, { error: "Método no permitido." });
  } catch (error) {
    handleError(res, error);
  }
}

// ── /api/agenda/accesos (solo Ailén) ── GET: lista · POST {nombre}: crea · PATCH {token, activo}
export async function handleAgendaAccesos(req, res, env = process.env) {
  if (!isAdmin(req, env) || viewerToken(req)) return send(res, 401, { error: "Sesión inválida o expirada." });
  try {
    const q = db(env);
    if (req.method === "GET") {
      const [accesos, comentarios] = await Promise.all([
        q("agenda_accesos?select=token,nombre,activo,created_at,ultimo_acceso&order=created_at.desc"),
        q("agenda_comentarios?select=token,resuelto"),
      ]);
      const conteo = {};
      for (const c of comentarios) {
        if (!c.token) continue;
        conteo[c.token] ??= { total: 0, pendientes: 0 };
        conteo[c.token].total++;
        if (!c.resuelto) conteo[c.token].pendientes++;
      }
      return send(res, 200, { accesos: accesos.map((a) => ({ ...a, comentarios: conteo[a.token] || { total: 0, pendientes: 0 } })) });
    }
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const nombre = String(body.nombre || "").replace(/<[^>]*>/g, "").trim().slice(0, 80);
      if (!nombre) return send(res, 400, { error: "Poné el nombre de la persona." });
      const token = crypto.randomBytes(18).toString("base64url");
      const [row] = await q("agenda_accesos", { method: "POST", prefer: "return=representation", body: { token, nombre } });
      return send(res, 201, { acceso: { ...row, comentarios: { total: 0, pendientes: 0 } } });
    }
    if (req.method === "PATCH") {
      const body = await readJsonBody(req);
      const token = String(body.token || "");
      if (!TOKEN_RE.test(token)) return send(res, 400, { error: "Link inválido." });
      await q(`agenda_accesos?token=eq.${encodeURIComponent(token)}`, { method: "PATCH", body: { activo: Boolean(body.activo) } });
      return send(res, 200, { ok: true });
    }
    send(res, 405, { error: "Método no permitido." });
  } catch (error) {
    handleError(res, error);
  }
}
