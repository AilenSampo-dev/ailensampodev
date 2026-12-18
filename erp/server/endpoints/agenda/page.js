import { handleAgendaPage } from "../../agenda-api-handlers.js";

export default async function handler(req, res) {
  await handleAgendaPage(req, res, process.env);
}
