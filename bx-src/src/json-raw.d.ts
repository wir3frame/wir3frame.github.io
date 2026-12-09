// JSON.rawJSON (ES2025, "JSON.parse source text access"): in Chrome 114+, Firefox 135+, Safari 18.4+ and
// Node 21+, but not yet in TypeScript's library.
interface JSON {
  rawJSON(text: string): unknown;
}
