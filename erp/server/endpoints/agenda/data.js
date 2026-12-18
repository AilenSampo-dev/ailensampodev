import { handleAgendaData } from "../../agenda-api-handlers.js";

export default async function handler(req, res) {
  await handleAgendaData(req, res, process.env);
}
