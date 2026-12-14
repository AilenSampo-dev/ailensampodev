import { useEffect, useState } from "react";
import { cargarPropuestaPublica, responderPropuesta } from "../lib/propuesta-api.js";

/** Página pública /propuesta/<token>: el cliente ve la propuesta y la demo, y responde. */

const t = {
  paper: "#FFFFFF",
  soft: "#FAF7FE",
  ink: "#1A0E33",
  muted: "rgba(26,14,51,0.58)",
  faint: "rgba(26,14,51,0.32)",
  line: "rgba(26,14,51,0.10)",
  plum: "#3A1E66",
  lilac: "#E1ADFF",
  pink: "#F656BF",
  yellow: "#FAF26F",
  mint: "#2FA98A",
  mintBg: "#ABE3D2",
  fTitle: "'Egyptian Slate', 'Roboto Slab', Georgia, serif",
  fBody: "'Nunito Sans', system-ui, sans-serif",
  fMono: "'DM Mono', ui-monospace, monospace",
};

const css = `
@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap');
@font-face{font-family:'Egyptian Slate';src:url('/fonts/EgyptianSlateRg.woff2') format('woff2');font-weight:400;font-display:swap}
@font-face{font-family:'Egyptian Slate';src:url('/fonts/EgyptianSlateMedium.woff2') format('woff2');font-weight:500;font-display:swap}
@font-face{font-family:'Egyptian Slate';src:url('/fonts/EgyptianSlateBd.woff2') format('woff2');font-weight:700;font-display:swap}
@font-face{font-family:'Nunito Sans';src:url('/fonts/Nunito-VariableFont_wght.woff2') format('woff2');font-weight:200 1000;font-display:swap}
*{box-sizing:border-box}
body{margin:0;background:${t.paper}}
.pp{min-height:100vh;font-family:${t.fBody};color:${t.ink};background:${t.paper};
  background-image:radial-gradient(${t.plum}14 1px,transparent 1.2px);background-size:22px 22px}
.pp-wrap{max-width:760px;margin:0 auto;padding:40px 20px 72px}
.pp-mark{font-family:${t.fMono};font-size:24px;letter-spacing:1px}
.pp-mark span{color:${t.pink}}
.pp-kick{font-family:${t.fMono};font-size:12px;letter-spacing:2px;color:${t.muted};margin:6px 0 34px;text-transform:uppercase}
.pp h1{font-family:${t.fTitle};font-weight:700;font-size:clamp(32px,6vw,46px);line-height:1.05;color:${t.plum};margin:0 0 10px}
.pp .lead{font-size:18px;line-height:1.6;color:${t.muted};margin:0 0 30px;white-space:pre-line}
.pp-cards{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:40px}
.pp-card{display:block;text-decoration:none;color:inherit;background:${t.paper};border:1px solid ${t.line};border-radius:16px;padding:22px;transition:transform .15s,box-shadow .15s}
.pp-card:hover{transform:translateY(-2px);box-shadow:0 12px 30px -18px ${t.plum}66}
.pp-card b{display:block;font-family:${t.fTitle};font-weight:700;font-size:22px;color:${t.plum};margin:10px 0 4px}
.pp-card small{font-size:14px;color:${t.muted};line-height:1.45;display:block}
.pp-card .tag{font-family:${t.fMono};font-size:11px;letter-spacing:1.5px;color:${t.pink}}
.pp-card.demo{background:${t.plum};border-color:${t.plum}}
.pp-card.demo b{color:#fff}.pp-card.demo small{color:#ffffffb3}.pp-card.demo .tag{color:${t.lilac}}
.pp-box{background:${t.soft};border:1px solid ${t.line};border-radius:18px;padding:26px}
.pp-box h2{font-family:${t.fTitle};font-weight:700;font-size:26px;color:${t.plum};margin:0 0 6px}
.pp-box p{margin:0 0 20px;color:${t.muted};line-height:1.55}
.pp-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}
.pp-opt{min-height:56px;border-radius:14px;border:2px solid ${t.line};background:#fff;font:700 16px ${t.fBody};color:${t.ink};cursor:pointer}
.pp-opt.on.ok{border-color:${t.mint};background:${t.mintBg}55;color:#14614f}
.pp-mod{min-height:76px;padding:10px 14px;text-align:left}
.pp-mod small{display:block;font-weight:500;font-size:13px;line-height:1.35;margin-top:4px;color:${t.muted}}
.pp-opt.on.no{border-color:${t.pink};background:${t.pink}14;color:#a3237a}
.pp label{display:block;font-size:14px;font-weight:700;margin:0 0 6px}
.pp input,.pp textarea{width:100%;font:16px ${t.fBody};color:${t.ink};border:1.5px solid ${t.line};border-radius:12px;padding:12px 14px;background:#fff;margin-bottom:14px}
.pp textarea{min-height:96px;resize:vertical}
.pp input:focus,.pp textarea:focus,.pp-opt:focus-visible,.pp-send:focus-visible{outline:3px solid ${t.lilac};outline-offset:1px}
.pp-send{width:100%;min-height:54px;border:0;border-radius:999px;font:800 16px ${t.fBody};color:#fff;background:${t.plum};cursor:pointer}
.pp-send:disabled{background:${t.faint};cursor:not-allowed}
.pp-err{color:${t.pink};font-size:14px;margin:0 0 12px}
.pp-foot{margin-top:40px;font-family:${t.fMono};font-size:12px;color:${t.faint};text-align:center}
.pp-done{text-align:center;padding-top:40px}
.pp-done .big{display:inline-grid;place-items:center;width:72px;height:72px;border-radius:50%;font-size:34px;margin-bottom:18px}
@media(max-width:620px){.pp-cards,.pp-opts{grid-template-columns:1fr}}
`;

function Shell({ children }) {
  return (
    <div className="pp">
      <style>{css}</style>
      <div className="pp-wrap">
        <a href="https://ailensampo.com" target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "none" }}><div className="pp-mark">s<span>(a)</span></div></a>
        <div className="pp-kick"><a href="https://ailensampo.com" target="_blank" rel="noreferrer" style={{ color: "inherit", textDecoration: "none" }}>Ailén Sampó · Arquitectura de Sistemas Digitales</a></div>
        {children}
        <div className="pp-foot"><a href="https://ailensampo.com" target="_blank" rel="noreferrer" style={{ color: "inherit" }}>s(a)ó · ailensampo.com</a></div>
      </div>
    </div>
  );
}

export default function ResponderPropuestaPage({ token }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [datos, setDatos] = useState(null);
  const [decision, setDecision] = useState(null);
  const [modalidad, setModalidad] = useState(null);
  const [nombre, setNombre] = useState("");
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [hecho, setHecho] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const d = await cargarPropuestaPublica(token);
        setDatos(d);
        if (d.representante) setNombre(d.representante);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const enviar = async () => {
    if (!decision || nombre.trim().length < 3 || (decision === "aprobada" && !modalidad)) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await responderPropuesta({ token, decision, modalidad: decision === "aprobada" ? modalidad : null, nombre: nombre.trim(), comentario: comentario.trim() });
      setHecho(r);
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  };

  if (loading) return <Shell><p className="lead">Cargando la propuesta…</p></Shell>;
  if (!datos) return <Shell><p className="pp-err">{error || "Enlace no válido."}</p></Shell>;

  const resp = hecho ? { decision: hecho.decision, modalidad: hecho.modalidad } : datos.respuesta;
  if (resp) {
    const ok = resp.decision === "aprobada";
    return (
      <Shell>
        <div className="pp-done">
          <div className="big" style={{ background: ok ? `${t.mintBg}` : `${t.pink}22`, color: ok ? "#14614f" : t.pink }}>{ok ? "✓" : "·"}</div>
          <h1>{ok ? "¡Propuesta aprobada!" : "Recibimos tu respuesta"}</h1>
          {ok && resp.modalidad && <p className="pp-kick" style={{ margin: "0 0 14px", color: t.pink }}>Modalidad: {resp.modalidad === "compra" ? "Compra" : "Suscripción"}</p>}
          <p className="lead">
            {ok
              ? "Muchas gracias por la confianza. Dentro de las próximas 48 horas hábiles me comunicaré para coordinar el contrato y el inicio del proyecto."
              : "Muchas gracias por su tiempo. Si desea que revisemos algún aspecto de la propuesta, puede responder el correo recibido."}
          </p>
          {(datos.pdfUrl || datos.demoUrl) && (
            <p style={{ fontSize: 14, color: t.muted }}>
              {datos.pdfUrl && <a href={datos.pdfUrl} target="_blank" rel="noreferrer" style={{ color: t.plum }}>Ver la propuesta</a>}
              {datos.pdfUrl && datos.demoUrl && " · "}
              {datos.demoUrl && <a href={datos.demoUrl} target="_blank" rel="noreferrer" style={{ color: t.plum }}>Ver la demo</a>}
            </p>
          )}
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="pp-kick" style={{ margin: "0 0 10px", color: t.pink }}>Propuesta para {datos.negocio || "su empresa"}</div>
      <h1>{datos.proyecto}</h1>
      {datos.mensaje && <p className="lead">{datos.mensaje}</p>}

      <div className="pp-cards">
        {datos.pdfUrl && (
          <a className="pp-card" href={datos.pdfUrl} target="_blank" rel="noreferrer">
            <span className="tag">(01) DOCUMENTO</span>
            <b>Propuesta comercial</b>
            <small>Diagnóstico, alcance, inversión y condiciones. Documento PDF.</small>
          </a>
        )}
        {datos.demoUrl && (
          <a className="pp-card demo" href={datos.demoUrl} target="_blank" rel="noreferrer">
            <span className="tag">(02) DEMO NAVEGABLE</span>
            <b>Demo del proyecto</b>
            <small>El sitio y el panel de gestión en funcionamiento, con datos de ejemplo.</small>
          </a>
        )}
      </div>

      <div className="pp-box">
        <h2>Respuesta a la propuesta</h2>
        <p>Una vez revisada la propuesta, puede registrar aquí su respuesta.</p>
        <div className="pp-opts" role="radiogroup" aria-label="Tu respuesta">
          <button type="button" role="radio" aria-checked={decision === "aprobada"} className={`pp-opt ok${decision === "aprobada" ? " on" : ""}`} onClick={() => setDecision("aprobada")}>
            Apruebo la propuesta
          </button>
          <button type="button" role="radio" aria-checked={decision === "rechazada"} className={`pp-opt no${decision === "rechazada" ? " on" : ""}`} onClick={() => setDecision("rechazada")}>
            No la apruebo
          </button>
        </div>
        {decision === "aprobada" && (
          <>
            <label>Modalidad de contratación</label>
            <div className="pp-opts" role="radiogroup" aria-label="Modalidad">
              <button type="button" role="radio" aria-checked={modalidad === "compra"} className={`pp-opt ok pp-mod${modalidad === "compra" ? " on" : ""}`} onClick={() => setModalidad("compra")}>
                Compra<small>Se abona la implementación; los primeros 6 meses de servicio quedan bonificados</small>
              </button>
              <button type="button" role="radio" aria-checked={modalidad === "suscripcion"} className={`pp-opt ok pp-mod${modalidad === "suscripcion" ? " on" : ""}`} onClick={() => setModalidad("suscripcion")}>
                Suscripción<small>Sin pago inicial; cuota mensual con recargo del 20% y permanencia de 24 meses</small>
              </button>
            </div>
          </>
        )}
        <label htmlFor="pp-nombre">Nombre y apellido</label>
        <input id="pp-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" />
        <label htmlFor="pp-com">{decision === "rechazada" ? "Motivo (opcional)" : "Comentarios (opcional)"}</label>
        <textarea
          id="pp-com"
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          placeholder={decision === "rechazada" ? "Precio, alcance, plazos u otro motivo." : "Consultas o comentarios adicionales."}
        />
        {error && <p className="pp-err" role="alert">{error}</p>}
        <button className="pp-send" disabled={!decision || nombre.trim().length < 3 || (decision === "aprobada" && !modalidad) || enviando} onClick={enviar}>
          {enviando ? "Enviando…" : decision === "rechazada" ? "Enviar respuesta" : "Confirmar aprobación"}
        </button>
      </div>
    </Shell>
  );
}
