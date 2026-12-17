// GitHub Pages cannot set frame-ancestors. Do not start a game, tool or
// editor inside another site's frame, even before the engine opens its DB.
if (typeof window !== "undefined" && window.self !== window.top) {
  document.body.replaceChildren("Open BX in its own tab to play.");
  throw new Error("BX cannot run in a frame.");
}

// Opt-in per tab. This is a UI safeguard, not authentication for a server.
export const developerMode = () => import.meta.env.DEV || sessionStorage.getItem("bx.developer") === "on";

export function startTool(load: () => Promise<unknown>) {
  if (!developerMode() && !confirm("Enable developer mode for this tab? These tools can read and change your local games.")) {
    location.replace("../");
    return;
  }
  if (!import.meta.env.DEV) sessionStorage.setItem("bx.developer", "on");
  void load();
}
