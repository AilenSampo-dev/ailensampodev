import { useState } from "react";
import { X, Send, Copy, Presentation } from "lucide-react";
import { enviarPropuesta } from "../lib/propuesta-api.js";
import { opcionesATexto, labelOpcion } from "../lib/propuesta-opciones.js";

const t = {
  paper: "#FFFFFF",
  ink: "#1A0E33",
  muted: "rgba(26,14,51,0.46)",
  faint: "rgba(26,14,51,0.28)",
  line: "rgba(26,14,51,0.09)",
  plum: "#3A1E66",
  pink: "#F656BF",
  mint: "#2FA98A",
  blue: "#6882EB",
  yellow: "#E0B93A",
  fTitle: "'Egyptian Slate', 'Roboto Slab', Georgia, serif",
  fBody: "'Nunito Sans', system-ui, sans-serif",
  fMono: "'DM Mono', ui-monospace, monospace",
};

const ESTADO = {
  enviada: { label: "Enviada", color: t.blue },
  vista: { label: "Vista", color: t.yellow },
  aprobada: { label: "Aprobada", color: t.mint },
  rechazada: { label: "No aprobada", color: t.pink },
};

export function estadoPropuesta(p) {
  if (!p) return null;
  if (p.estado === "enviada" && p.vistaAt) return "vista";
  return p.estado;
}

const fecha = (iso) => (iso ? new Date(iso).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "—");

function slug(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function emailDe(cliente) {
  const e = cliente?.email?.trim();
  if (e?.includes("@")) return e;
  const c = cliente?.contacto?.trim();
  return c?.includes("@") ? c : "";
}

const Label = ({ children }) => (
  <div style={{ fontFamily: t.fMono, fontSize: 10, letterSpacing: 1.4, color: t.muted, margin: "16px 0 6px", textTransform: "uppercase" }}>{children}</div>
);
const inputStyle = { width: "100%", border: `1.5px solid ${t.line}`, borderRadius: 10, padding: "10px 12px", fontSize: 14, fontFamily: t.fBody, color: t.ink };

export default function PropuestaModal({ proyecto, cliente, onSave, onClose }) {
  const p = proyecto.propuesta;
  const base = `/propuestas/${slug(cliente?.negocio || proyecto.nombre)}`;
  const [email, setEmail] = useState(p?.enviadoA || emailDe(cliente));
  const [pdfUrl, setPdfUrl] = useState(p?.pdfUrl || `${base}/propuesta.pdf`);
  const [demoUrl, setDemoUrl] = useState(p?.demoUrl || `${base}/demo/index.html`);
  const [mensaje, setMensaje] = useState(
    p?.mensaje ||
      `Tal como conversamos, le comparto la propuesta para ${cliente?.negocio || "su empresa"} junto con una demo navegable del proyecto terminado.`
  );
  const [opciones, setOpciones] = useState(opcionesATexto(p?.opciones));
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const [ok, setOk] = useState(null);
  const [copiado, setCopiado] = useState(false);

  const est = estadoPropuesta(p);
  const link = p?.token ? `${window.location.origin}/propuesta/${p.token}` : ok?.url;
  const respondida = p?.estado === "aprobada";

  const enviar = async () => {
    setEnviando(true);
    setError(null);
    try {
      const r = await enviarPropuesta({ proyectoId: proyecto.id, pdfUrl, demoUrl, mensaje, email, opciones });
      setOk(r);
      onSave(r.proyecto || { ...proyecto, propuesta: r.propuesta });
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      /* sin permiso de portapapeles */
    }
  };

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(26,14,51,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: t.paper, borderRadius: 16, width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto", padding: "28px 28px 24px", fontFamily: t.fBody, color: t.ink }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <div style={{ fontFamily: t.fMono, fontSize: 10, letterSpacing: 1.4, color: t.muted }}>{(cliente?.negocio || "").toUpperCase()}</div>
            <div style={{ fontFamily: t.fTitle, fontSize: 24, fontWeight: 700, color: t.plum, marginTop: 4 }}>Propuesta · {proyecto.nombre}</div>
          </div>
          <button onClick={onClose} aria-label="Cerrar" style={{ background: "transparent", border: 0, color: t.muted, padding: 4 }}>
            <X size={18} />
          </button>
        </div>

        {p && (
          <div style={{ marginTop: 18, border: `1px solid ${t.line}`, borderRadius: 12, padding: 14, fontSize: 13, lineHeight: 1.6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: ESTADO[est]?.color }} />
              <strong style={{ color: ESTADO[est]?.color }}>{ESTADO[est]?.label}</strong>
            </div>
            <div style={{ color: t.muted }}>Enviada a {p.enviadoA} · {fecha(p.enviadoAt)}</div>
            <div style={{ color: t.muted }}>{p.vistaAt ? `Abierta por el cliente · ${fecha(p.vistaAt)}` : "Todavía no la abrió"}</div>
            {p.respuesta && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${t.line}` }}>
                <div>
                  <strong>{p.respuesta.nombre}</strong> respondió el {fecha(p.respuesta.fecha)}
                  {p.respuesta.modalidad && <> · modalidad <strong>{labelOpcion(p, p.respuesta.modalidad) || p.respuesta.modalidad}</strong></>}
                </div>
                {p.respuesta.comentario && <div style={{ marginTop: 4, whiteSpace: "pre-line" }}>“{p.respuesta.comentario}”</div>}
              </div>
            )}
            {link && (
              <button onClick={copiar} style={{ marginTop: 10, background: "transparent", border: `1px solid ${t.line}`, borderRadius: 99, padding: "4px 10px", fontSize: 11, color: t.plum, display: "flex", alignItems: "center", gap: 4 }}>
                <Copy size={11} /> {copiado ? "Copiado" : "Copiar enlace del cliente"}
              </button>
            )}
          </div>
        )}

        {!respondida && (
          <>
            <Label>Email del cliente</Label>
            <input style={inputStyle} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Label>Propuesta (PDF)</Label>
            <input style={inputStyle} value={pdfUrl} onChange={(e) => setPdfUrl(e.target.value)} placeholder="/propuestas/cliente/propuesta.pdf o https://…" />
            <Label>Demo</Label>
            <input style={inputStyle} value={demoUrl} onChange={(e) => setDemoUrl(e.target.value)} placeholder="/propuestas/cliente/demo/index.html o https://…" />
            <div style={{ fontSize: 12, color: t.faint, marginTop: 6 }}>
              Las rutas que empiezan con / salen de <span style={{ fontFamily: t.fMono }}>erp/public</span>. Subí ahí el PDF y la demo antes del deploy.
            </div>
            <Label>Mensaje</Label>
            <textarea style={{ ...inputStyle, minHeight: 96, resize: "vertical" }} value={mensaje} onChange={(e) => setMensaje(e.target.value)} />
            <Label>Opciones al aprobar</Label>
            <textarea style={{ ...inputStyle, minHeight: 72, resize: "vertical", fontSize: 13 }} value={opciones} onChange={(e) => setOpciones(e.target.value)} />
            <div style={{ fontSize: 12, color: t.faint, marginTop: 6 }}>
              Una por línea: <span style={{ fontFamily: t.fMono }}>Nombre | detalle</span>. El cliente elige una al aprobar.
            </div>

            {error && <div style={{ color: t.pink, fontSize: 13, marginTop: 12 }}>{error}</div>}
            {ok && <div style={{ color: t.mint, fontSize: 13, marginTop: 12 }}>Enviada a {ok.to}. Te llega un mail cuando responda.</div>}

            <button
              onClick={enviar}
              disabled={enviando || !email.includes("@")}
              style={{ marginTop: 18, width: "100%", background: enviando ? t.faint : t.plum, color: "#fff", border: 0, borderRadius: 99, padding: 13, fontSize: 14, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
            >
              <Send size={14} /> {enviando ? "Enviando…" : p ? "Reenviar propuesta" : "Enviar propuesta"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function PropuestaBtn({ onClick, propuesta }) {
  const est = estadoPropuesta(propuesta);
  const e = ESTADO[est];
  const color = e?.color || t.muted;
  return (
    <button
      onClick={onClick}
      title={e ? `Propuesta ${e.label.toLowerCase()}` : "Enviar propuesta"}
      style={{
        background: e ? `${color}18` : "transparent",
        border: `1px solid ${e ? color : t.line}`,
        borderRadius: 99,
        color,
        fontSize: 11,
        fontWeight: 600,
        padding: "4px 10px",
        display: "flex",
        alignItems: "center",
        gap: 4,
        whiteSpace: "nowrap",
      }}
    >
      <Presentation size={11} /> {e ? `Propuesta ${e.label.toLowerCase()}` : "Enviar propuesta"}
    </button>
  );
}
