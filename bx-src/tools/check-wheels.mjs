// Use release-specific PyPI metadata for the packages in both engine folders.
// The custom bxapi build is verified against its pinned source by vendor-engine.
import { readdir } from "node:fs/promises";

const engine = new URL("../public/engine/", import.meta.url);
const files = await readdir(engine, { recursive: true });
for (const path of files.filter(f => f.endsWith(".whl"))) {
  const [name, version] = path.split(/[\\/]/).pop().split("-");
  if (name === "bxapi") continue;
  if (!/^[\w.]+$/.test(name) || !/^[\w.+]+$/.test(version)) throw new Error("Invalid wheel filename");
  const res = await fetch(`https://pypi.org/pypi/${name}/${version}/json`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Could not check ${name} ${version} (HTTP ${res.status})`);
  const { vulnerabilities } = await res.json();
  const active = vulnerabilities.filter(v => !v.withdrawn);
  console.log(name, version, active.map(v => v.id).join(", ") || "no published advisories");
  if (active.length) process.exitCode = 1;
}
