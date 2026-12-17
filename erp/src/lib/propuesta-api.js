import { getToken } from "./erp-api.js";

export async function enviarPropuesta({ proyectoId, pdfUrl, demoUrl, mensaje, email }) {
  const token = getToken();
  const res = await fetch("/api/propuesta/enviar", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ proyectoId, pdfUrl, demoUrl, mensaje, email }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "No se pudo enviar la propuesta.");
  return data;
}

export async function cargarPropuestaPublica(token, { vistaPrevia = false } = {}) {
  const res = await fetch(`/api/propuesta/publico?token=${encodeURIComponent(token)}${vistaPrevia ? "&vista-previa=1" : ""}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Enlace no válido.");
  return data;
}

export async function responderPropuesta({ token, decision, nombre, comentario }) {
  const res = await fetch("/api/propuesta/publico", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, decision, nombre, comentario, userAgent: navigator.userAgent.slice(0, 512) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "No se pudo registrar tu respuesta.");
  return data;
}
