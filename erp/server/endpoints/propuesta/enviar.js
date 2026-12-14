import { handlePropuestaEnviar } from "../../propuesta-api-handlers.js";

export default async function handler(req, res) {
  await handlePropuestaEnviar(req, res, process.env);
}
