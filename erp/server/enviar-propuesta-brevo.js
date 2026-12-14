import { normalizeEmail, resolveAdminEmail, resolveAdminCopyMail } from "./brevo-admin-copy.js";
import { postBrevoEmail, sendWithAdminCopy } from "./brevo-send.js";
import { transactionalEmailHtml, wrapEmailShell, emailCta, SA } from "./email-brand.js";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function brevoConfig(env) {
  const apiKey = env.BREVO_API_KEY;
  const fromEmail = normalizeEmail(env.BREVO_FROM_EMAIL || env.PROPOSAL_NOTIFY_EMAIL);
  if (!apiKey || !fromEmail) {
    const err = new Error("Configurá BREVO_API_KEY y BREVO_FROM_EMAIL.");
    err.status = 503;
    throw err;
  }
  return { apiKey, fromEmail };
}

/** Email al cliente con el enlace único a la propuesta (PDF + demo + botón de respuesta). */
export async function enviarEnlacePropuestaBrevo(data, env = process.env) {
  const { apiKey, fromEmail } = brevoConfig(env);
  const adminEmail = resolveAdminEmail(env);
  const to = normalizeEmail(data.to);
  const url = String(data.url || "");
  const cliente = String(data.cliente || "");
  const proyecto = String(data.proyecto || "");
  const representante = String(data.representante || "");
  const mensaje = String(data.mensaje || "");

  const saludo = `Hola${representante ? ` ${esc(representante)}` : ""},`;
  const intro =
    (mensaje ? `${esc(mensaje).replace(/\n/g, "<br>")}<br><br>` : "") +
    `Le comparto la propuesta${proyecto ? ` <strong>${esc(proyecto)}</strong>` : ""}${cliente ? ` para ${esc(cliente)}` : ""}. En el enlace encontrará el documento, la demo navegable del proyecto y la opción para registrar su respuesta.`;

  const htmlContent = transactionalEmailHtml({
    saludo,
    intro,
    ctaHref: url,
    ctaLabel: "Ver la propuesta",
    nota: "El enlace es personal. Desde allí puede aprobar la propuesta y elegir la modalidad de contratación, o indicar que no la aprueba.",
    linkFallback: "Si el botón no funciona, copie este enlace:",
  });

  const textContent = [
    `Hola${representante ? ` ${representante}` : ""},`,
    "",
    mensaje,
    mensaje ? "" : null,
    `Propuesta${proyecto ? ` ${proyecto}` : ""}${cliente ? ` para ${cliente}` : ""}:`,
    url,
    "",
    "s(a) · Ailén Sampó · Arquitectura de Sistemas Digitales",
    "www.ailensampo.com",
  ]
    .filter((l) => l !== null)
    .join("\n");

  return sendWithAdminCopy({
    apiKey,
    fromEmail,
    to,
    adminEmail,
    env,
    payload: {
      sender: { name: "Ailén Sampó · s(a)", email: fromEmail },
      to: [{ email: to, name: representante || cliente || to }],
      subject: `Propuesta · ${proyecto || cliente || "s(a)"}`,
      textContent,
      htmlContent,
    },
    adminCopy: {
      subject: `[Copia ERP] Propuesta enviada · ${proyecto || cliente}`,
      textContent: [`Propuesta enviada a ${to}`, `Proyecto: ${proyecto}`, `Cliente: ${cliente}`, "", url].join("\n"),
      htmlContent: transactionalEmailHtml({
        saludo: "Hola,",
        intro: `Copia ERP — propuesta <strong>${esc(proyecto)}</strong> enviada a <strong>${esc(to)}</strong>${cliente ? ` (${esc(cliente)})` : ""}.`,
        ctaHref: url,
        ctaLabel: "Abrir la página del cliente",
        nota: "Te llega otro aviso cuando el cliente responda.",
        linkFallback: "Enlace enviado al cliente:",
      }),
    },
  });
}

/** Aviso a Ailén cuando el cliente responde. */
export async function avisarRespuestaPropuestaBrevo(data, env = process.env) {
  const { apiKey, fromEmail } = brevoConfig(env);
  const admin = resolveAdminEmail(env);
  if (!admin.includes("@")) return { ok: false };

  const aprobada = data.decision === "aprobada";
  const titulo = aprobada ? `Propuesta APROBADA${data.modalidad ? ` · ${data.modalidad}` : ""}` : "Propuesta NO aprobada";
  const color = aprobada ? "#2FA98A" : SA.pink;

  const inner = `
<p style="margin:0 0 8px;font-family:${SA.mono};font-size:12px;letter-spacing:1px;color:${SA.grey};">RESPUESTA DEL CLIENTE</p>
<p style="margin:0 0 18px;font-size:24px;font-weight:700;color:${color};">${titulo}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;font-size:15px;line-height:1.5;color:${SA.ink};">
<tr><td style="padding:6px 0;color:${SA.grey};width:120px;">Proyecto</td><td style="padding:6px 0;"><strong>${esc(data.proyecto)}</strong></td></tr>
<tr><td style="padding:6px 0;color:${SA.grey};">Cliente</td><td style="padding:6px 0;">${esc(data.cliente)}</td></tr>
<tr><td style="padding:6px 0;color:${SA.grey};">Respondió</td><td style="padding:6px 0;">${esc(data.nombre)}${data.clienteEmail ? ` · ${esc(data.clienteEmail)}` : ""}</td></tr>
${data.modalidad ? `<tr><td style="padding:6px 0;color:${SA.grey};">Modalidad</td><td style="padding:6px 0;"><strong>${esc(data.modalidad)}</strong></td></tr>` : ""}
<tr><td style="padding:6px 0;color:${SA.grey};">Fecha</td><td style="padding:6px 0;">${esc(data.fecha)}</td></tr>
</table>
${data.comentario ? `<p style="margin:18px 0 0;padding:14px 16px;background:${SA.paper2};border-left:3px solid ${color};font-size:15px;line-height:1.55;color:${SA.ink};">${esc(data.comentario).replace(/\n/g, "<br>")}</p>` : ""}
${emailCta(data.erpUrl, "Abrir el ERP")}`;

  const recipients = [admin];
  const meta = resolveAdminCopyMail(fromEmail, recipients, env);
  return postBrevoEmail(apiKey, {
    ...meta,
    sender: { ...meta.sender, name: "s(a) ERP · propuestas" },
    to: [{ email: admin, name: "Ailén Sampó" }],
    subject: `${titulo} · ${data.proyecto}${data.cliente ? ` (${data.cliente})` : ""}`,
    textContent: [
      titulo,
      `Proyecto: ${data.proyecto}`,
      `Cliente: ${data.cliente}`,
      `Respondió: ${data.nombre} ${data.clienteEmail || ""}`,
      data.modalidad ? `Modalidad: ${data.modalidad}` : "",
      `Fecha: ${data.fecha}`,
      data.comentario ? `\nComentario:\n${data.comentario}` : "",
    ].join("\n"),
    htmlContent: wrapEmailShell(inner, { preheader: `${titulo} por ${data.nombre}` }),
  });
}

/** Confirmación al cliente de que su respuesta quedó registrada. */
export async function confirmarRespuestaClienteBrevo(data, env = process.env) {
  const { apiKey, fromEmail } = brevoConfig(env);
  const to = normalizeEmail(data.to);
  if (!to.includes("@")) return { ok: false };
  const aprobada = data.decision === "aprobada";
  const cuerpo = aprobada
    ? `Muchas gracias. Registramos la aprobación de la propuesta <strong>${esc(data.proyecto)}</strong>${data.modalidad ? `, modalidad <strong>${esc(data.modalidad)}</strong>` : ""}. Dentro de las próximas 48 horas hábiles me comunicaré para coordinar el contrato y el inicio del proyecto.`
    : `Muchas gracias por su tiempo. Registramos su respuesta sobre la propuesta <strong>${esc(data.proyecto)}</strong>. Si desea que revisemos algún aspecto, puede responder este correo.`;
  const inner = `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${SA.ink};">Hola ${esc(data.nombre)},</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${SA.grey};">${cuerpo}</p>
<p style="margin:0;font-size:15px;line-height:1.6;color:${SA.ink};">Ailén</p>`;
  return postBrevoEmail(apiKey, {
    sender: { name: "Ailén Sampó · s(a)", email: fromEmail },
    to: [{ email: to, name: data.nombre }],
    subject: aprobada ? `Propuesta aprobada · ${data.proyecto}` : `Respuesta recibida · ${data.proyecto}`,
    textContent: `Hola ${data.nombre},\n\n${cuerpo.replace(/<[^>]+>/g, "")}\n\nAilén`,
    htmlContent: wrapEmailShell(inner),
  });
}
