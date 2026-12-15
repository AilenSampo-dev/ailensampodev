/**
 * Opciones que el cliente elige al aprobar una propuesta.
 * Por defecto: Compra / Suscripción. Cada propuesta puede traer las suyas (ej.: planes mensuales).
 * Formato de texto en el ERP: una opción por línea, "Nombre | detalle".
 */
export const OPCIONES_DEFAULT = [
  { id: "compra", label: "Compra", detalle: "Se abona la implementación; los primeros 6 meses de servicio quedan bonificados" },
  { id: "suscripcion", label: "Suscripción", detalle: "Sin pago inicial; cuota mensual con recargo del 20% y permanencia de 24 meses" },
];

function slugId(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function opcionesATexto(opciones) {
  return (opciones?.length ? opciones : OPCIONES_DEFAULT).map((o) => (o.detalle ? `${o.label} | ${o.detalle}` : o.label)).join("\n");
}

export function parseOpciones(texto) {
  if (Array.isArray(texto)) return texto;
  const vistos = new Set();
  const out = [];
  for (const linea of String(texto || "").split("\n")) {
    const [label, ...resto] = linea.split("|");
    const l = label.trim().slice(0, 80);
    if (!l) continue;
    const def = OPCIONES_DEFAULT.find((o) => o.label.toLowerCase() === l.toLowerCase());
    let id = def?.id || slugId(l) || `opcion-${out.length + 1}`;
    while (vistos.has(id)) id = `${id}-${out.length + 1}`;
    vistos.add(id);
    out.push({ id, label: l, detalle: resto.join("|").trim().slice(0, 240) });
  }
  return out.slice(0, 6);
}

export function opcionesDe(propuesta) {
  return propuesta?.opciones?.length ? propuesta.opciones : OPCIONES_DEFAULT;
}

export function labelOpcion(propuesta, id) {
  return opcionesDe(propuesta).find((o) => o.id === id)?.label || "";
}
