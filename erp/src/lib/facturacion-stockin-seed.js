import { crearMesFacturacion } from "./facturacion-model.js";

const STOCKIN_MESES = [
  {
    mes: "2026-07",
    etapa: "Licencia de uso — Mes 1 · ERP jun–ago 2026",
    servicioDesde: "2026-06-01",
    servicioHasta: "2026-08-31",
    documentoDetalle: {
      numero: "DS-2026-007",
      templateKey: "stockin-lavanda-2026-07",
    },
    importe: {
      moneda: "USD",
      total: "1500",
    },
    notas: "ERP (Anexo A): desarrollo bonificado USD 0 + licencia mes 1 USD 1.500.",
  },
  {
    mes: "2026-08",
    etapa: "Licencia de uso — Mes 2 · Elixio Coins sep 2026",
    servicioDesde: "2026-09-01",
    servicioHasta: "2026-09-30",
    documentoDetalle: {
      numero: "DS-2026-008",
      templateKey: "stockin-lavanda-2026-08",
    },
    importe: {
      moneda: "USD",
      total: "1500",
    },
    notas: "Elixio Coins: desarrollo bonificado USD 0 + licencia mes 2 USD 1.500. Resumen período USD 3.000.",
  },
  {
    mes: "2026-09",
    etapa: "Licencia de uso — Mes 3 · ERP + Elixio Coins sep–oct 2026",
    servicioDesde: "2026-09-05",
    servicioHasta: "2026-10-13",
    documentoDetalle: {
      numero: "DS-2026-009",
      templateKey: "stockin-lavanda-2026-09",
    },
    importe: {
      moneda: "USD",
      total: "1500",
    },
    notas: "Alcance nuevo (Calendario comercial, Tableros IT) bonificado USD 0 + Elixio Coins bonificado USD 0 + licencia mes 3 USD 1.500.",
  },
  {
    mes: "2026-10",
    etapa: "Licencia de uso — Mes 4 · ERP + Elixio Coins oct–nov 2026",
    servicioDesde: "2026-10-01",
    servicioHasta: "2026-11-12",
    documentoDetalle: {
      numero: "DS-2026-010",
      templateKey: "stockin-lavanda-2026-10",
    },
    importe: {
      moneda: "USD",
      total: "1500",
    },
    notas: "Alcance nuevo bonificado USD 0 + Elixio Coins bonificado USD 0 + licencia mes 4 USD 1.500.",
  },
  {
    mes: "2026-11",
    etapa: "Licencia de uso — Mes 5 · ERP + Elixio Coins nov–dic 2026",
    servicioDesde: "2026-11-13",
    servicioHasta: "2026-12-11",
    documentoDetalle: {
      numero: "DS-2026-011",
      templateKey: "stockin-lavanda-2026-11",
    },
    importe: {
      moneda: "USD",
      total: "1500",
    },
    notas: "Alcance nuevo (portal distribuidores, notificaciones, monitoreo competencia) bonificado USD 0 + Elixio Coins bonificado USD 0 + licencia mes 5 USD 1.500.",
  },
];

export function esClienteStockin(cliente) {
  const slug = String(cliente?.slug || "").toLowerCase();
  const negocio = String(cliente?.negocio || "").toLowerCase();
  return slug === "stockin-lavanda" || negocio.includes("stockin");
}

function mergeMes(base, seed) {
  const next = structuredClone(base);
  if (seed.etapa && !next.etapa) next.etapa = seed.etapa;
  if (seed.notas && !next.notas) next.notas = seed.notas;
  if (seed.documentoDetalle) {
    next.documentoDetalle = { ...next.documentoDetalle, ...seed.documentoDetalle };
    if (!next.documentoDetalle.numero && seed.documentoDetalle.numero) {
      next.documentoDetalle.numero = seed.documentoDetalle.numero;
    }
    if (!next.documentoDetalle.templateKey && seed.documentoDetalle.templateKey) {
      next.documentoDetalle.templateKey = seed.documentoDetalle.templateKey;
    }
  }
  if (seed.importe) {
    next.importe = { ...next.importe, ...seed.importe };
    if (!next.importe.total && seed.importe.total) next.importe.total = seed.importe.total;
  }
  return next;
}

/** Agrega julio y agosto 2026 si faltan (Stockin Lavanda). */
export function asegurarFacturacionStockin(cliente, facturacion = []) {
  if (!esClienteStockin(cliente)) return facturacion;
  const byMes = new Map(facturacion.map((m) => [m.mes, m]));
  const out = [...facturacion];
  for (const seed of STOCKIN_MESES) {
    const existente = byMes.get(seed.mes);
    if (existente) {
      const idx = out.findIndex((m) => m.mes === seed.mes);
      if (idx >= 0) out[idx] = mergeMes(out[idx], seed);
    } else {
      out.push(mergeMes(crearMesFacturacion(seed.mes), seed));
    }
  }
  return out;
}
