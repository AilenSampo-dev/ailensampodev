import { handleAgendaComentarios } from "../../agenda-api-handlers.js";

export default async function handler(req, res) {
  await handleAgendaComentarios(req, res, process.env);
}
