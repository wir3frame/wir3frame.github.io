// Generate src/engine/osrlib.ts: TypeScript types for osrlib's models, from osrlib itself.
// Runs the vendored Pyodide + osrlib wheel under Node (run `npm run vendor` first), asks pydantic for
// the JSON Schema of each top-level type, and compiles them with json-schema-to-typescript.
// Inputs (commands, adventure documents) use pydantic's validation schema; outputs (views, events,
// results) use its serialization schema, so the types match what the engine returns as JSON.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadPyodide } from "pyodide";
import { compile } from "json-schema-to-typescript";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = join(ROOT, "public", "engine");
const OUT = join(ROOT, "src", "engine", "osrlib.ts");

const manifest = JSON.parse(await readFile(join(ENGINE, "manifest.json"), "utf8"));
const py = await loadPyodide({ indexURL: join(ENGINE, "pyodide") + "/" });
await py.loadPackage(["pydantic", "micropip"]);
py.FS.writeFile(`/tmp/${manifest.osrlibWheel}`, await readFile(join(ENGINE, manifest.osrlibWheel)));
await py.pyimport("micropip").install(`emfs:/tmp/${manifest.osrlibWheel}`);

const schemaJson = py.runPython(`
import json
from pydantic import TypeAdapter
from pydantic.json_schema import GenerateJsonSchema
from osrlib.core.character import Character
from osrlib.core.validation import Rejection
from osrlib.crawl.adventure import Adventure
from osrlib.crawl.battle import BattleCandidate, BattleRoundPreview
from osrlib.crawl.commands import AnyCommand, CommandResult, SessionMode
from osrlib.crawl.events import AnyEvent
from osrlib.crawl.views import PlayerView

# (exported name, type, mode): validation for what BX sends in, serialization for what comes back.
TYPES = [
    ("Command", AnyCommand, "validation"),
    ("AdventurePayload", Adventure, "validation"),
    ("BattleCandidate", BattleCandidate, "serialization"),
    ("PlayerView", PlayerView, "serialization"),
    ("GameEvent", AnyEvent, "serialization"),
    ("CommandResult", CommandResult, "serialization"),
    ("BattleRoundPreview", BattleRoundPreview, "serialization"),
    ("Rejection", Rejection, "serialization"),
    ("Character", Character, "serialization"),
    ("SessionMode", SessionMode, "serialization"),
]
class Schema(GenerateJsonSchema):
    """bxcore dumps with model_dump(mode="json"), which writes every field, defaults included:
    in output types a field with a default is always present, so mark it required."""
    def field_is_required(self, field, total):
        if self.mode == "serialization":
            return not field.get("serialization_exclude")
        return super().field_is_required(field, total)

keys, combined = TypeAdapter.json_schemas(
    [(name, mode, TypeAdapter(tp)) for name, tp, mode in TYPES],
    ref_template="#/$defs/{model}",
    schema_generator=Schema,
)
defs = combined.get("$defs", {})

import re
LINK = re.compile(r"\\[([^\\]]+)\\]\\[[^\\]]*\\]")  # mkdocs cross-references: [\`Name\`][osrlib.x.Name]

def short(text):
    """First paragraph of a docstring, with cross-reference links reduced to their text."""
    para = LINK.sub(r"\\1", text.strip().split("\\n\\n")[0]).replace("\\n", " ")
    return para if len(para) <= 300 else para[:297].rsplit(" ", 1)[0] + "..."

def tidy(node, top=False):
    """Drop per-field titles (they become one named type per field) and shorten descriptions."""
    if isinstance(node, dict):
        if not top:
            node.pop("title", None)
        if "$ref" in node and len(node) > 1:
            # A $ref with its own description makes the converter copy the type (Direction1, ...);
            # wrapped in allOf it refers to the one shared type and keeps the field's comment.
            node["allOf"] = [{"$ref": node.pop("$ref")}]
        if isinstance(node.get("description"), str):
            node["description"] = short(node["description"])
        for k, v in node.items():
            if k in ("properties", "$defs", "patternProperties"):
                for sub in v.values():
                    tidy(sub, top=(k == "$defs"))
            else:
                tidy(v)
    elif isinstance(node, list):
        for v in node:
            tidy(v)

for d in defs.values():
    tidy(d, top=True)

# pydantic names a model twice ("X-Input", "X-Output") when it is used both ways, even when the two
# schemas match. Merge every pair that is identical once its own references are merged the same way.
SUFFIX = re.compile(r"-(Input|Output)$")
def rename(text):
    return re.sub(r'#/\\$defs/([A-Za-z0-9_]+)-(?:Input|Output)"',
                  lambda m: f'#/$defs/{m.group(1)}"' if m.group(1) in same else m.group(0), text)
same = {SUFFIX.sub("", k) for k in defs if k.endswith("-Input") and SUFFIX.sub("-Output", k) in defs}
while True:  # drop pairs that differ, until every remaining pair only depends on merged pairs
    differ = {b for b in same if rename(json.dumps(defs[f"{b}-Input"], sort_keys=True))
              != rename(json.dumps(defs[f"{b}-Output"], sort_keys=True))}
    if not differ:
        break
    same -= differ
if same:
    defs = json.loads(rename(json.dumps(defs)))
    for b in same:
        defs[b] = defs.pop(f"{b}-Input")
        del defs[f"{b}-Output"]
    keys = json.loads(rename(json.dumps({f"{n}|{m}": v for (n, m), v in keys.items()})))
    keys = {tuple(k.split("|")): v for k, v in keys.items()}

# Pairs that really differ: the output version (what BX reads) keeps the plain name, and the
# input version (what BX writes, in commands and adventures) is named XInput.
def plain(m):
    base, kind = m.group(1), m.group(2)
    return f'#/$defs/{base}Input"' if kind == "Input" else f'#/$defs/{base}"'
text = re.sub(r'#/\\$defs/([A-Za-z0-9_]+)-(Input|Output)"', plain, json.dumps({"defs": defs, "keys": {f"{n}|{m}": v for (n, m), v in keys.items()}}))
both = json.loads(text)
defs = {}
for k, v in both["defs"].items():
    m = SUFFIX.search(k)
    name = (SUFFIX.sub("", k) + ("Input" if m.group(1) == "Input" else "")) if m else k
    if m:
        v["title"] = name
    defs[name] = v
keys = {tuple(k.split("|")): v for k, v in both["keys"].items()}
props = {}
for name, _, mode in TYPES:
    schema = keys[(name, mode)]
    if "$ref" not in schema:  # unions come back inline: give them a named definition
        defs[name] = {**schema, "title": name}
        schema = {"$ref": f"#/$defs/{name}"}
    props[name] = schema
json.dumps({
    "title": "OsrlibTypes",
    "type": "object",
    "properties": props,
    "required": list(props),
    "additionalProperties": False,
    "$defs": defs,
})
`);
const schema = JSON.parse(schemaJson);

const banner = `/* Generated by tools/gen-types.mjs from osrlib ${manifest.osrlib} (Pyodide ${manifest.pyodide}). Do not edit by hand:
 * run \`npm run types\` after upgrading osrlib. Rules content described here is Open Game Content (see LICENSE-OGL.md). */`;
let ts = await compile(schema, "OsrlibTypes", {
  bannerComment: banner,
  additionalProperties: false,
  unreachableDefinitions: false,
  strictIndexSignatures: true,
  format: true,
});

// Drop the wrapper interface that only existed to hold the top-level types.
ts = ts.replace(/\/\*\*?[^]*?\*\/\s*export interface OsrlibTypes \{[^]*?\n\}\n|export interface OsrlibTypes \{[^]*?\n\}\n/, "");

// Export a short alias for each top-level type that pydantic named differently.
const aliases = [];
for (const [name, s] of Object.entries(schema.properties)) {
  const ref = s.$ref?.replace("#/$defs/", "");
  const title = schema.$defs[ref]?.title;
  const tsName = (title ?? ref ?? name).replace(/[^A-Za-z0-9_]/g, "");
  if (tsName !== name && !new RegExp(`export (type|interface) ${name}\\b`).test(ts)) {
    aliases.push(`export type ${name} = ${tsName};`);
  }
}
if (aliases.length) ts += `\n// Short names for the top-level types.\n${aliases.join("\n")}\n`;

await writeFile(OUT, ts);
const count = (ts.match(/^export (type|interface) /gm) ?? []).length;
console.log(`wrote ${OUT.replace(ROOT + "/", "")}: ${count} types, ${(ts.length / 1024).toFixed(0)} KB`);
