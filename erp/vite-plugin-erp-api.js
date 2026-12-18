import {
  handleCalendarioData,
  handleCalendarioImg,
  handleCalendarioComentarios,
  handleCalendarioAccesos,
} from "./server/calendario-api-handlers.js";
import {
  handleAgendaPage,
  handleAgendaData,
  handleAgendaComentarios,
  handleAgendaAccesos,
} from "./server/agenda-api-handlers.js";
import {
  handleAuthLogin,
  handleErpData,
  handleErpHealth,
  handleAuthStatus,
  handleErpHistory,
  handleErpHistoryRestore,
  handleErpSeedStockin,
} from "./server/erp-api-handlers.js";
import { handleContratoEnviar, handleContratoPublico } from "./server/contrato-api-handlers.js";
import { handleAddendumEnviar, handleAddendumPublico } from "./server/addendum-api-handlers.js";
import { handleFacturacionEnviarDetalle } from "./server/facturacion-api-handlers.js";
import { handlePropuestaEnviar, handlePropuestaPublico } from "./server/propuesta-api-handlers.js";
import { passwordRequired } from "./server/auth.js";

const ROUTES = {
  "/api/auth/login": handleAuthLogin,
  "/api/auth/status": handleAuthStatus,
  "/api/erp/data": handleErpData,
  "/api/erp/health": handleErpHealth,
  "/api/erp/history": handleErpHistory,
  "/api/erp/history-restore": handleErpHistoryRestore,
  "/api/erp/seed-stockin": handleErpSeedStockin,
  "/api/contrato/enviar": handleContratoEnviar,
  "/api/contrato/publico": handleContratoPublico,
  "/api/addendum/enviar": handleAddendumEnviar,
  "/api/addendum/publico": handleAddendumPublico,
  "/api/facturacion/enviar-detalle": handleFacturacionEnviarDetalle,
  "/api/propuesta/enviar": handlePropuestaEnviar,
  "/api/propuesta/publico": handlePropuestaPublico,
  "/api/calendario/data": handleCalendarioData,
  "/api/calendario/img": handleCalendarioImg,
  "/api/calendario/comentarios": handleCalendarioComentarios,
  "/api/calendario/accesos": handleCalendarioAccesos,
  "/api/agenda/page": handleAgendaPage,
  "/api/agenda/data": handleAgendaData,
  "/api/agenda/comentarios": handleAgendaComentarios,
  "/api/agenda/accesos": handleAgendaAccesos,
};

/** Dev: auth + backup ERP vía middleware Vite */
export function erpApiPlugin() {
  return {
    name: "erp-api",
    configureServer(server) {
      // Igual que el rewrite de vercel.json: /calendario/<link> → página pública del calendario.
      server.middlewares.use((req, _res, next) => {
        const m = req.url?.match(/^\/calendario\/([A-Za-z0-9_-]+)\/?(\?.*)?$/);
        if (m && m[1] !== "index.html") req.url = "/calendario/index.html";
        // Igual que el rewrite de vercel.json: /agenda/<link> → página de la agenda (la sirve la API, con el link).
        const a = req.url?.match(/^\/agenda\/([A-Za-z0-9_-]{16,64})\/?(\?.*)?$/);
        if (a) req.url = `/api/agenda/page?t=${a[1]}`;
        next();
      });
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0];
        const handler = ROUTES[path];
        if (!handler) return next();

        if (req.url?.startsWith("/api/auth/status") && req.method === "GET" && !passwordRequired()) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ ok: true, cloudBackup: false, passwordRequired: false }));
          return;
        }

        try {
          await handler(req, res, process.env);
        } catch (e) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: e.message || "Error interno" }));
        }
      });
    },
  };
}
