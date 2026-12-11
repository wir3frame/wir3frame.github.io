// The rules engine's loading bar: what the title screen, the editor and the debug console show while
// Pyodide, osrlib and bxapi download and start. On a first visit that's about 18 MB; after that the
// service worker (src/sw.ts) serves it from the browser's cache and the bar fills in a moment.
import type { BootProgress } from "./api";
import type { LocalTransport } from "./local-engine";

const STEPS: Record<Exclude<BootProgress["step"], "download">, { at: number; text: string }> = {
  storage: { at: 0.82, text: "Opening your saved games…" },
  packages: { at: 0.84, text: "Loading pydantic…" },
  unpack: { at: 0.87, text: "Unpacking osrlib and bxapi…" },
  import: { at: 0.89, text: "Starting osrlib and bxapi…" },
  start: { at: 0.98, text: "Opening the database…" },
};

const mb = (n: number) => (n / 1048576).toFixed(1);

/**
 * Show the engine's progress in `status` (its text) with a bar after it, until `done()` is called.
 * The bar is a real <progress>, so screen readers hear it too.
 */
export function showBootProgress(transport: LocalTransport, status: HTMLElement): { done(): void } {
  const bar = document.createElement("progress");
  bar.className = "boot-bar";
  bar.max = 1;
  bar.value = 0;
  bar.setAttribute("aria-label", "Loading the rules engine");
  status.after(bar);
  let loaded = 0;
  let total = 0;
  let step: { at: number; text: string } | null = null;
  const draw = () => {
    const downloading = total > 0 && loaded < total;
    const share = total ? (0.8 * loaded) / total : 0;
    bar.value = downloading ? share : Math.max(share, step?.at ?? 0);
    status.textContent = downloading ? `Downloading the rules engine… ${mb(loaded)} of ${mb(total)} MB` : (step?.text ?? "Starting the rules engine…");
  };
  transport.onProgress = (p) => {
    if (p.step === "download") ({ loaded, total } = p);
    else step = STEPS[p.step];
    draw();
  };
  return {
    done() {
      transport.onProgress = null;
      bar.remove();
    },
  };
}
