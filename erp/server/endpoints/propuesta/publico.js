import { handlePropuestaPublico } from "../../propuesta-api-handlers.js";

export default async function handler(req, res) {
  await handlePropuestaPublico(req, res, process.env);
}
