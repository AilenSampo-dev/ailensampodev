import { handleAgendaAccesos } from "../../agenda-api-handlers.js";

export default async function handler(req, res) {
  await handleAgendaAccesos(req, res, process.env);
}
