// Generate src/engine/bxapi.ts: TypeScript types for bxapi's whole HTTP API, from bxapi itself.
// Boots the vendored engine under Node (run `npm run vendor` first), asks bxapi for its OpenAPI
// document, and compiles it with json-schema-to-typescript into:
//   - one type per schema (osrlib's models included: PlayerView, Command, every event, ...)
//   - `Operations`: for each operationId, its path parameters, query, request body and response
//   - `OPERATIONS`: each operationId's method and path, for the client to build requests
// Request and response shapes differ: bxapi writes every field of a response (some as null), while a
// request may leave out fields that have defaults. So in a response every field is required, and a
// schema used both ways gets an `…Input` copy for the request side, with the plain name for responses.
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { compile } from "json-schema-to-typescript";
import { ROOT, bootEngine } from "./engine-node.mjs";

const OUT = join(ROOT, "src", "engine", "bxapi.ts");
const { py, manifest } = await bootEngine();
const doc = JSON.parse(py.runPython("bxhost.openapi()"));

const LINK = /\[([^\]]+)\]\[[^\]]*\]/g; // mkdocs cross-references: [`Name`][osrlib.x.Name]
const short = (text) => {
  const para = text.trim().split("\n\n")[0].replace(LINK, "$1").replace(/\n/g, " ");
  return para.length <= 300 ? para : para.slice(0, 297).replace(/\s+\S*$/, "") + "...";
};
const REF = "#/components/schemas/";
const refName = (ref) => ref.slice(REF.length);

// 1. Names: FastAPI splits a model into X-Input / X-Output when its two schemas differ. The response
//    side keeps the plain name; the request side is XInput.
const rename = (n) => n.replace(/-Output$/, "").replace(/-Input$/, "Input");
let schemas = {};
for (const [name, s] of Object.entries(doc.components.schemas)) schemas[rename(name)] = s;
const walk = (node, fn) => {
  if (Array.isArray(node)) node.forEach((v) => walk(v, fn));
  else if (node && typeof node === "object") {
    fn(node);
    for (const v of Object.values(node)) walk(v, fn);
  }
};
const renameRefs = (node, map) =>
  walk(node, (n) => {
    if (typeof n.$ref === "string" && n.$ref.startsWith(REF)) n.$ref = REF + map(refName(n.$ref));
  });
renameRefs(schemas, rename);

// 2. Operations: path params, query, body and response per operationId.
const JSON_CT = "application/json";
const ops = [];
for (const [path, item] of Object.entries(doc.paths)) {
  for (const [method, op] of Object.entries(item)) {
    const params = (where) => {
      const list = (op.parameters ?? []).filter((p) => p.in === where);
      return {
        type: "object",
        properties: Object.fromEntries(list.map((p) => [p.name, { ...p.schema, description: p.description }])),
        required: list.filter((p) => p.required).map((p) => p.name),
        additionalProperties: false,
      };
    };
    const body = op.requestBody?.content?.[JSON_CT]?.schema;
    const ok = Object.entries(op.responses).find(([status]) => status.startsWith("2"));
    const response = ok?.[1].content?.[JSON_CT]?.schema ?? { type: "null" };
    renameRefs(body, rename);
    renameRefs(response, rename);
    ops.push({ id: op.operationId, method: method.toUpperCase(), path, summary: op.summary, pathParams: params("path"), query: params("query"), body, response });
  }
}

// 3. Which schemas each side reaches.
const reach = (roots) => {
  const seen = new Set();
  const todo = [];
  walk(roots, (n) => n.$ref?.startsWith(REF) && todo.push(refName(n.$ref)));
  while (todo.length) {
    const n = todo.pop();
    if (seen.has(n) || !schemas[n]) continue;
    seen.add(n);
    walk(schemas[n], (m) => m.$ref?.startsWith(REF) && todo.push(refName(m.$ref)));
  }
  return seen;
};
const inputs = reach(ops.map((o) => [o.body, o.query, o.pathParams]));
const outputs = reach(ops.map((o) => o.response));

// 4. A schema both sides use gets an XInput copy; the request side's references move to the copies.
const shared = [...inputs].filter((n) => outputs.has(n) && !n.endsWith("Input"));
const toInput = (n) => (shared.includes(n) ? `${n}Input` : n);
for (const n of shared) schemas[`${n}Input`] = structuredClone(schemas[n]);
for (const n of [...inputs].map(toInput)) renameRefs(schemas[n], toInput);
for (const o of ops) for (const part of [o.body, o.query, o.pathParams]) renameRefs(part, toInput);

// 5. In a response every field is present: mark them required.
for (const n of outputs) {
  walk(schemas[n], (node) => {
    if (node.type === "object" && node.properties) node.required = Object.keys(node.properties);
  });
}

// 6. Drop copies that came out identical to their response schema (a model whose fields all lack
//    defaults), repeating until only real differences are left.
let dropped = new Set();
for (;;) {
  const canon = (n) => JSON.stringify(schemas[n], (k, v) =>
    k === "$ref" && v.endsWith("Input") && dropped.has(refName(v).slice(0, -5)) ? v.slice(0, -5) : k === "title" ? undefined : v);
  const more = shared.filter((n) => !dropped.has(n) && canon(`${n}Input`) === canon(n));
  if (!more.length) break;
  more.forEach((n) => dropped.add(n));
}
for (const n of dropped) delete schemas[`${n}Input`];
const undup = (r) => (r.endsWith("Input") && dropped.has(r.slice(0, -5)) ? r.slice(0, -5) : r);
renameRefs(schemas, undup);
for (const o of ops) for (const part of [o.body, o.query, o.pathParams]) renameRefs(part, undup);
for (const [n, s] of Object.entries(schemas)) s.title = n;

// 7. Tidy: no per-field titles (each would become its own type), short descriptions, and a $ref with
//    its own description wrapped in allOf so the converter refers to the shared type instead of copying it.
const tidy = (node, top = false) => {
  if (Array.isArray(node)) return node.forEach((v) => tidy(v));
  if (!node || typeof node !== "object") return;
  if (!top) delete node.title;
  if (typeof node.description === "string") node.description = short(node.description);
  delete node.examples;
  delete node.example;
  if (Array.isArray(node.prefixItems)) {
    // JSON Schema 2020 tuples (like a position [x, y]); the converter reads the draft-07 form.
    node.items = node.prefixItems;
    node.additionalItems = false;
    delete node.prefixItems;
  }
  if (node.$ref && Object.keys(node).length > 1) {
    node.allOf = [{ $ref: node.$ref }];
    delete node.$ref;
    delete node.type; // the referenced schema says it
    if ("default" in node) {
      // The converter reads a default's JS type into the type (\`Visibility & string\`): keep it as text.
      node.description = `${node.description ? node.description + " " : ""}Default: \`${JSON.stringify(node.default)}\`.`;
      delete node.default;
    }
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === "properties" || k === "patternProperties") Object.values(v).forEach((p) => tidy(p));
    else tidy(v);
  }
};
for (const s of Object.values(schemas)) tidy(s, true);
for (const o of ops) for (const part of [o.body, o.query, o.pathParams, o.response]) tidy(part);

const root = {
  title: "Operations",
  description: "Each bxapi operation, by operationId: its path parameters, query, request body and response.",
  type: "object",
  properties: Object.fromEntries(
    ops.map((o) => [
      o.id,
      {
        description: `${o.method} ${o.path}: ${o.summary}.`,
        type: "object",
        properties: { path: o.pathParams, query: o.query, ...(o.body ? { body: o.body } : {}), response: o.response },
        required: ["path", "query", ...(o.body ? ["body"] : []), "response"],
        additionalProperties: false,
      },
    ]),
  ),
  required: ops.map((o) => o.id),
  additionalProperties: false,
  // Under `definitions` every schema is exported (unreachableDefinitions), not only the referenced ones:
  // Problem, for one, appears only in error responses.
  definitions: schemas,
};
walk(root, (n) => {
  if (typeof n.$ref === "string" && n.$ref.startsWith(REF)) n.$ref = "#/definitions/" + refName(n.$ref);
});
const banner = `/* Generated by tools/gen-types.mjs from bxapi ${manifest.bxapi} (osrlib ${manifest.osrlib}, Pyodide ${manifest.pyodide}). Do not edit
 * by hand: run \`npm run types\` after upgrading bxapi or osrlib. Rules content described here is Open Game Content (see LICENSE-OGL.md). */`;
let ts = await compile(root, "Operations", {
  bannerComment: banner,
  additionalProperties: false,
  unreachableDefinitions: true,
  strictIndexSignatures: true,
  maxItems: -1, // bounded arrays stay arrays (party: string[], not a union of 21 tuples)
  format: true,
  $refOptions: {},
});

const table = ops.map((o) => `  ${o.id}: [${JSON.stringify(o.method)}, ${JSON.stringify(o.path)}],`).join("\n");
ts += `
/** Each operation's HTTP method and path template. */
export const OPERATIONS = {
${table}
} as const satisfies Record<keyof Operations, readonly [string, string]>;

export type OperationId = keyof Operations;

/** Any command a session accepts (the body of send_command). bxapi's \`Command\` is only their common base. */
export type AnyCommand = Operations["send_command"]["body"];
/** Any event a command can report. */
export type GameEvent = CommandOutcome["events"][number];
`;

await writeFile(OUT, ts);
const names = [...ts.matchAll(/^export (?:type|interface) (\w+)/gm)].map((m) => m[1]);
const numbered = names.filter((n) => /\d$/.test(n));
console.log(
  `wrote ${OUT.replace(ROOT + "/", "")}: ${ops.length} operations, ${names.length} types` +
    ` (${dropped.size} identical copies dropped, ${shared.length - dropped.size} Input copies)` +
    (numbered.length ? `; numbered duplicates: ${numbered.join(", ")}` : "") +
    `, ${(ts.length / 1024).toFixed(0)} KB`,
);
