import crypto from "crypto";
import { loadErpData, saveErpData, isCloudBackupEnabled } from "./supabase-erp.js";
import { publicAppUrl } from "./contrato-publico.js";
import { estadoLegacyDesdePipeline } from "../src/lib/proyecto-etapas.js";
import { parseOpciones, opcionesDe, labelOpcion } from "../src/lib/propuesta-opciones.js";
import {
  enviarEnlacePropuestaBrevo,
  avisarRespuestaPropuestaBrevo,
  confirmarRespuestaClienteBrevo,
} from "./enviar-propuesta-brevo.js";

/**
 * Propuestas comerciales con respuesta del cliente.
 * Flujo: ERP envía enlace único → /propuesta/<token> (PDF + demo) → el cliente aprueba o no →
 * queda en proyecto.propuesta y llega un aviso a ADMIN_EMAIL.
 */

export const DECISIONES = { aprobada: "Aprobada", rechazada: "No aprobada" };

export function propuestaUrl(token, env = process.env) {
  return `${publicAppUrl(env)}/propuesta/${token}`;
}

function fail(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/** Acepta URLs absolutas (https://…) o rutas del propio ERP (/propuestas/…). */
function absUrl(raw, env) {
  const u = String(raw || "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith("/")) return `${publicAppUrl(env)}${u}`;
  return "";
}

function emailCliente(cliente) {
  const e = cliente?.email?.trim();
  if (e?.includes("@")) return e;
  const c = cliente?.contacto?.trim();
  if (c?.includes("@")) return c;
  return "";
}

function findByToken(data, token) {
  const proyecto = (data.proyectos || []).find((p) => p.propuesta?.token === token);
  if (!proyecto) return null;
  const cliente = (data.clientes || []).find((c) => c.id === proyecto.clienteId);
  return { proyecto, cliente };
}

function clientIp(req) {
  const xf = req.headers?.["x-forwarded-for"] || req.headers?.["X-Forwarded-For"];
  if (xf) return String(xf).split(",")[0].trim();
  return req.headers?.["x-real-ip"] || req.socket?.remoteAddress || "—";
}

/**
 * El panel guarda el JSON completo de proyectos. Si una pestaña vieja del ERP guarda después de que
 * el cliente respondió, pisaría la respuesta. Esto conserva la versión del servidor cuando es más nueva.
 */
export function mergePropuestasServidor(entrantes, guardados) {
  if (!Array.isArray(entrantes) || !Array.isArray(guardados)) return entrantes;
  return entrantes.map((p) => {
    const s = guardados.find((x) => x.id === p.id);
    if (!s?.propuesta) return p;
    const a = p.propuesta?.actualizadoAt || "";
    const b = s.propuesta.actualizadoAt || "";
    if (b <= a) return p;
    const next = { ...p, propuesta: s.propuesta };
    // Si el servidor movió el pipeline por la propuesta (enviada → negociación), también se conserva.
    if ((s.pipeline?.actualizadoEn || "") > (p.pipeline?.actualizadoEn || "")) {
      next.pipeline = s.pipeline;
      next.estado = s.estado;
    }
    return next;
  });
}

// ─── Pipeline de etapas: la propuesta lo mantiene al día ─────────────
const TZ = "America/Argentina/Buenos_Aires";
const diaLocal = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: TZ });

function moverEtapa(pl, hasta) {
  if (pl.etapaActualId === hasta) return pl;
  return {
    ...pl,
    etapaActualId: hasta,
    historial: [...(pl.historial || []), { desde: pl.etapaActualId, hasta, en: new Date().toISOString(), origen: "propuesta" }],
  };
}

function conPipeline(proyecto, fn) {
  if (!proyecto.pipeline?.datos) return proyecto;
  const pl = fn({ ...proyecto.pipeline, datos: { ...proyecto.pipeline.datos } });
  pl.actualizadoEn = new Date().toISOString();
  return { ...proyecto, pipeline: pl, estado: estadoLegacyDesdePipeline(pl.etapaActualId) || proyecto.estado };
}

/** Al enviar: completa "Enviada" (fecha + vigencia 30 días), guarda la demo y avanza si estaba antes. */
export function pipelineAlEnviar(proyecto, { demoUrl }) {
  return conPipeline(proyecto, (pl) => {
    const vence = new Date(Date.now() + 30 * 864e5);
    pl.datos.enviada = { ...(pl.datos.enviada || {}), fechaEnvio: diaLocal(), vigenciaHasta: diaLocal(vence) };
    const prop = { ...(pl.datos.propuesta || {}) };
    if (!prop.demoHtml && demoUrl) prop.demoHtml = demoUrl;
    pl.datos.propuesta = prop;
    return ["lead", "diagnostico", "propuesta"].includes(pl.etapaActualId) ? moverEtapa(pl, "enviada") : pl;
  });
}

/** Al responder: deja la respuesta en notas de "Enviada"; si aprueba, pasa a Negociación. */
export function pipelineAlResponder(proyecto, { decision, modalidad, nombre, comentario, fechaTxt }) {
  const modTxt = labelOpcion(proyecto.propuesta, modalidad);
  return conPipeline(proyecto, (pl) => {
    const txt = `Respuesta del cliente: ${decision === "aprobada" ? `APROBADA (${modTxt || "sin modalidad"})` : "NO aprobada"} por ${nombre} (${fechaTxt})${comentario ? ` — "${comentario}"` : ""}`;
    const env = { ...(pl.datos.enviada || {}) };
    env.notas = env.notas ? `${env.notas}\n${txt}` : txt;
    pl.datos.enviada = env;
    return decision === "aprobada" && pl.etapaActualId === "enviada" ? moverEtapa(pl, "negociacion") : pl;
  });
}

export async function enviarPropuestaAlCliente({ proyectoId, pdfUrl, demoUrl, mensaje, email, opciones }, env = process.env) {
  if (!isCloudBackupEnabled(env)) throw fail("Configurá Supabase para enviar propuestas con enlace al cliente.", 503);

  const data = await loadErpData(env);
  const idx = (data.proyectos || []).findIndex((p) => p.id === proyectoId);
  if (idx < 0) throw fail("Proyecto no encontrado.", 404);
  const proyecto = data.proyectos[idx];
  const cliente = (data.clientes || []).find((c) => c.id === proyecto.clienteId);

  if (proyecto.propuesta?.estado === "aprobada") throw fail("Esta propuesta ya fue aprobada.", 400);

  const to = String(email || "").trim() || emailCliente(cliente);
  if (!to.includes("@")) throw fail("Cargá el email del cliente.", 400);

  const pdf = absUrl(pdfUrl, env);
  const demo = absUrl(demoUrl, env);
  if (!pdf && !demo) throw fail("Cargá al menos el enlace de la propuesta o el de la demo.", 400);

  const prev = proyecto.propuesta || null;
  const reusar = prev?.token && prev.estado !== "rechazada";
  const historial = [...(prev?.historial || [])];
  if (prev?.respuesta) historial.push({ ...prev.respuesta, enviadoAt: prev.enviadoAt });

  const ahora = new Date().toISOString();
  const propuesta = {
    token: reusar ? prev.token : crypto.randomUUID(),
    estado: "enviada",
    pdfUrl: pdf,
    demoUrl: demo,
    mensaje: String(mensaje || "").slice(0, 2000),
    opciones: parseOpciones(opciones),
    enviadoAt: ahora,
    enviadoA: to,
    vistaAt: reusar ? prev.vistaAt || null : null,
    respuesta: null,
    historial,
    actualizadoAt: ahora,
  };

  data.proyectos[idx] = pipelineAlEnviar({ ...proyecto, propuesta }, { demoUrl: demo });
  await saveErpData(data, env);

  const url = propuestaUrl(propuesta.token, env);
  await enviarEnlacePropuestaBrevo(
    {
      to,
      url,
      cliente: cliente?.negocio || "",
      proyecto: proyecto.nombre,
      representante: cliente?.representante?.trim() || "",
      mensaje: propuesta.mensaje,
    },
    env
  );

  return { ok: true, to, url, propuesta, proyecto: data.proyectos[idx] };
}

export async function obtenerPropuestaPublica(token, env = process.env) {
  if (!isCloudBackupEnabled(env)) throw fail("Servicio no disponible.", 503);

  const data = await loadErpData(env);
  const found = findByToken(data, token);
  if (!found) throw fail("Enlace inválido o expirado.", 404);
  const { proyecto, cliente } = found;
  const p = proyecto.propuesta;

  // Primera apertura: queda registrada para ver en el ERP cuándo la miró.
  if (!p.vistaAt && p.estado === "enviada") {
    try {
      const idx = data.proyectos.findIndex((x) => x.id === proyecto.id);
      const ahora = new Date().toISOString();
      data.proyectos[idx] = { ...proyecto, propuesta: { ...p, vistaAt: ahora, actualizadoAt: ahora } };
      await saveErpData(data, env, { skipSnapshot: true });
    } catch {
      /* no bloquea la vista */
    }
  }

  return {
    negocio: cliente?.negocio || "",
    representante: cliente?.representante?.trim() || "",
    proyecto: proyecto.nombre,
    mensaje: p.mensaje || "",
    pdfUrl: p.pdfUrl || "",
    demoUrl: p.demoUrl || "",
    opciones: opcionesDe(p),
    estado: p.estado,
    respuesta: p.respuesta
      ? { decision: p.respuesta.decision, modalidad: p.respuesta.modalidad || null, nombre: p.respuesta.nombre, fecha: p.respuesta.fecha }
      : null,
  };
}

export async function responderPropuestaPublica(body, req, env = process.env) {
  const token = String(body.token || "").trim();
  const decision = String(body.decision || "").trim();
  const nombre = String(body.nombre || "").trim().slice(0, 120);
  const comentario = String(body.comentario || "").trim().slice(0, 2000);
  const modalidad = decision === "aprobada" ? String(body.modalidad || "").trim() : "";

  if (!token) throw fail("Enlace inválido.", 400);
  if (!DECISIONES[decision]) throw fail("Elegí si aprobás o no la propuesta.", 400);
  if (nombre.length < 3) throw fail("Escribí tu nombre y apellido.", 400);

  const data = await loadErpData(env);
  const found = findByToken(data, token);
  if (!found) throw fail("Enlace inválido o expirado.", 404);
  const { proyecto, cliente } = found;
  const p = proyecto.propuesta;
  if (p.respuesta) throw fail("Ya registramos tu respuesta a esta propuesta.", 400);
  if (decision === "aprobada" && !opcionesDe(p).some((o) => o.id === modalidad)) throw fail("Elegí una de las opciones de contratación.", 400);
  const modLabel = labelOpcion(p, modalidad);

  const ahora = new Date();
  const respuesta = {
    decision,
    modalidad: modalidad || null,
    nombre,
    comentario,
    fecha: ahora.toISOString(),
    ip: clientIp(req),
    userAgent: String(body.userAgent || req.headers?.["user-agent"] || "").slice(0, 512),
  };

  const fechaTxt = ahora.toLocaleString("es-AR", { dateStyle: "long", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });
  const idx = data.proyectos.findIndex((x) => x.id === proyecto.id);
  data.proyectos[idx] = pipelineAlResponder(
    { ...proyecto, propuesta: { ...p, estado: decision, respuesta, actualizadoAt: ahora.toISOString() } },
    { decision, modalidad, nombre, comentario, fechaTxt }
  );
  await saveErpData(data, env);
  let avisoError = null;
  try {
    await avisarRespuestaPropuestaBrevo(
      {
        decision,
        modalidad: modLabel,
        nombre,
        comentario,
        fecha: fechaTxt,
        cliente: cliente?.negocio || "",
        proyecto: proyecto.nombre,
        clienteEmail: p.enviadoA || emailCliente(cliente),
        erpUrl: publicAppUrl(env),
      },
      env
    );
  } catch (e) {
    avisoError = e.message;
  }

  const to = p.enviadoA || emailCliente(cliente);
  if (to) {
    try {
      await confirmarRespuestaClienteBrevo({ to, nombre, decision, modalidad: modLabel, proyecto: proyecto.nombre, cliente: cliente?.negocio || "" }, env);
    } catch {
      /* la respuesta ya quedó registrada */
    }
  }

  return { ok: true, decision, modalidad, fecha: fechaTxt, avisoError };
}
