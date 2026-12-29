// The editor's battlefields in the open (WILDERNESS-PLAN W3): fields drawn by hand for a named place, a
// site's approach, a town, a hex or an event, in the set pieces' own text format. Each can start from a
// field made for a kind of country, and is previewed as the battle screen draws it.
import { h } from "../game/dom";
import { groundOf } from "../iso/outdoors";
import { battleground, PLACES } from "../module/battleground";
import { compileSetPiece, GROUNDS, SET_PIECE_LEGEND, type SetPiece, setPieceProblems } from "../module/setpiece";
import { FIELD_KEYS } from "../module/sidecar";
import type { Ctx } from "./commands";
import { area, button, field, row, section, select, text } from "./form";
import { payloadOf } from "./model";
import { setPieceIsoPreview } from "./setpiece-iso";

type Kind = (typeof FIELD_KEYS)[number];
const KINDS: [Kind, string][] = [
  ["place", "a named place"],
  ["site", "a dungeon's door"],
  ["town", "a town"],
  ["hex", "a hex"],
  ["event", "an event that calls for it"],
];

let picked: string | null = null;
let kind: Kind = "place";
let named = "";
let country = PLACES[0]!.id;
/** Bring the panel into view when it is next drawn. */
let reveal = false;

/** What a key says, in words: "place:Mill Bridge" is "Mill Bridge". */
function keyText(key: string, ctx: Ctx): string {
  const i = key.indexOf(":");
  const [k, id] = [key.slice(0, i), key.slice(i + 1)];
  const p = payloadOf(ctx.doc());
  if (k === "site") return `The way to ${p.dungeons.find((d) => d.id === id)?.name ?? id}`;
  if (k === "town") return `Outside ${p.setting?.towns.find((t) => t.id === id)?.town.name ?? id}`;
  if (k === "hex") return `Hex ${id}`;
  if (k === "event") return `Event field “${id}”`;
  return id;
}

/** Open a field for the author, drawn for its country first if there isn't one. */
export function openField(ctx: Ctx, key: string) {
  picked = key;
  reveal = true;
  if (ctx.bx().world?.battlefields?.[key]) return ctx.render();
  ctx.change(() => void (((ctx.bx().world ??= {}).battlefields ??= {})[key] = battleground(PLACES.find((x) => x.id === country)!.place, String(Math.random()), 18)));
}

export function battlefieldsPanel(ctx: Ctx): HTMLElement | null {
  const p = payloadOf(ctx.doc());
  if (!p.setting) return null;
  const all = ctx.bx().world?.battlefields ?? {};
  if (picked && !all[picked]) picked = null;
  const put = (key: string, sp: SetPiece | null) =>
    ctx.change(() => {
      const w = (ctx.bx().world ??= {});
      const fields = (w.battlefields ??= {});
      if (sp) fields[key] = sp;
      else delete fields[key];
      if (!Object.keys(fields).length) delete w.battlefields;
    });
  const made = () => battleground(PLACES.find((x) => x.id === country)!.place, String(Math.random()), 18);

  const ids: [string, string][] =
    kind === "place"
      ? (p.setting.region?.places ?? []).map((x) => [x.name, x.name])
      : kind === "site"
        ? p.dungeons.map((d) => [d.id, d.name])
        : kind === "town"
          ? p.setting.towns.map((t) => [t.id, t.town.name])
          : [];
  if (ids.length && !ids.some(([id]) => id === named)) named = ids[0]![0];
  const key = `${kind}:${named}`;
  const from = select<string>(
    PLACES.map((x) => [x.id, x.name]),
    country,
    (v) => void (country = v),
  );
  const add = button("Draw a field", () => {
    if (!named) return;
    picked = key;
    if (!all[key]) put(key, made());
    else ctx.render();
  });
  const body: (HTMLElement | null)[] = [
    h("p", { class: "dim small", textContent: "Fights in the open get a battlefield made for the country they're in. Draw one of your own for a place that matters." }),
    row(
      field(
        "For",
        select<Kind>(KINDS, kind, (v) => {
          kind = v;
          named = "";
          ctx.render();
        }),
      ),
      field(
        kind === "hex" ? "Hex, such as 0706" : kind === "event" ? "Name" : "Which",
        ids.length
          ? select<string>(ids, named, (v) => void ((named = v), ctx.render()))
          : text(named, (v) => {
              named = v.trim();
              ctx.render();
            }),
      ),
      field("Start from", from),
    ),
    add,
    ...Object.keys(all).map((k) => button(keyText(k, ctx), () => ((picked = picked === k ? null : k), ctx.render()), k === picked ? "small" : "quiet small")),
  ];
  const sp = picked ? all[picked] : undefined;
  if (picked && sp) {
    const at = picked;
    const problems = setPieceProblems(sp);
    const drawing = area(
      sp.rows.join("\n"),
      (v) =>
        put(at, {
          ...sp,
          rows: v
            .split("\n")
            .map((r) => r.replace(/\s+$/, ""))
            .filter((r) => r.length),
        }),
      Math.min(26, sp.rows.length + 1),
    );
    drawing.classList.add("mono");
    drawing.spellcheck = false;
    drawing.cols = Math.min(132, Math.max(...sp.rows.map((r) => r.length), 20) + 4);
    drawing.style.maxWidth = "100%";
    const size = problems.length ? null : compileSetPiece(sp).battlefield;
    body.push(
      h("h3", { textContent: keyText(at, ctx) }),
      field(
        "Ground",
        select<string>(
          GROUNDS.map((g) => [g, g]),
          sp.ground ?? "clear",
          (v) => put(at, { ...sp, ground: v as SetPiece["ground"] }),
        ),
      ),
      h("p", { class: "dim small", textContent: `One character per 5-foot square${size ? `: ${size.width} × ${size.height} squares` : ""}. Any open square on the edge is a way out.` }),
      drawing,
      h("p", {
        class: "dim small",
        textContent: Object.entries(SET_PIECE_LEGEND)
          .map(([c, d]) => `${c} ${c === "#" ? "crag" : d.name}`)
          .join(" · "),
      }),
      problems.length
        ? h("ul", { class: "bad small" }, ...problems.map((t) => h("li", { textContent: t })))
        : setPieceIsoPreview(sp, groundOf(sp.ground ?? "clear", true), ["goblin", "goblin", "goblin", "goblin"]),
      row(
        button("Make another from “Start from”", () => confirm("Replace this field with a new one?") && put(at, made()), "quiet small"),
        button("Remove field", () => put(at, null), "quiet small danger"),
      ),
    );
  }
  const panel = section("Battlefields in the open", !!picked, ...body.filter((x): x is HTMLElement => !!x));
  if (reveal) {
    reveal = false;
    panel.open = true;
    requestAnimationFrame(() => panel.scrollIntoView({ block: "start", behavior: "smooth" }));
  }
  return panel;
}
