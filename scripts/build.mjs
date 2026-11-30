import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const result = await build({
  entryPoints: ["src/calendario.js"],
  bundle: true,
  minify: true,
  drop: ["console"],
  charset: "utf8",
  target: "es2022",
  write: false,
  metafile: true,
  outfile: "calendario.js"
});

const packages = new Map();
for (const input of Object.keys(result.metafile.inputs)) {
  const root = input.match(/^(.*node_modules\/(@[^/]+\/[^/]+|[^/]+))\//);
  if (root) packages.set(root[1], root[2]);
}

const notices = [];
for (const [root, name] of packages) {
  const files = (await readdir(root)).filter((file) => /^(license|copying|notice)([.-]|$)/i.test(file));
  const preferred = files.filter((file) => !/apache/i.test(file) || !files.some((other) => /mit/i.test(other)));
  for (const file of preferred) notices.push(name + " — " + file + "\n" + (await readFile(join(root, file), "utf8")).trim());
}

const licenseText = notices.join("\n\n").replaceAll("*/", "* /");
await writeFile("calendario.js", result.outputFiles[0].text + "\n/*! Licencias de terceros\n" + licenseText + "\n*/\n");
