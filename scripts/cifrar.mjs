import { readFile, writeFile } from "node:fs/promises";
import { Buffer, timelockEncrypt } from "tlock-js";
import { firstRoundAt, opensAt, quicknet, totalDays } from "../src/horario.js";

const [privateFile] = process.argv.slice(2);
if (!privateFile) throw new Error("Indicá la ruta de la fuente privada en base64.");

const source = await readFile(privateFile, "utf8");
const surprises = JSON.parse(Buffer.from(source.trim(), "base64").toString("utf8"));
if (!Array.isArray(surprises) || surprises.length !== totalDays) {
  throw new Error("El calendario debe tener 27 sorpresas.");
}

const network = quicknet();
const sealed = [];
for (const [index, surprise] of surprises.entries()) {
  const cutoff = opensAt(index);
  const round = firstRoundAt(cutoff);
  const payload = Buffer.from(JSON.stringify(surprise), "utf8");
  if (payload.length > 768) throw new Error("Una sorpresa supera el tamaño previsto.");
  const padded = Buffer.alloc(768, 32);
  padded.set(payload);
  sealed.push(await timelockEncrypt(round, padded, network));
}

await writeFile(new URL("../src/sorpresas-cifradas.json", import.meta.url), JSON.stringify(sealed, null, 2) + "\n", "utf8");
console.log("Se cifraron " + sealed.length + " ventanitas sin publicar su contenido.");