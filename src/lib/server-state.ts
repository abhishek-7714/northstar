import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { initialState, reduce, type Action } from "./state";
import type { AppState } from "./types";

/** Server-side app-state store (human decisions, approvals, audit). One file; writes are serialised so concurrent requests cannot interleave. */
const FILE = path.join(process.env.NORTHSTAR_STATE_DIR ?? path.join(process.cwd(), ".data"), "state.json");
let chain: Promise<unknown> = Promise.resolve();

export async function loadState(): Promise<AppState> {
  try { return { ...initialState(), ...JSON.parse(await fs.readFile(FILE, "utf8")) }; } catch { return initialState(); }
}
export function applyAction(a: Action): Promise<AppState> {
  const run = chain.then(async () => {
    const next = reduce(await loadState(), a);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(next, null, 1));
    return next;
  });
  chain = run.catch(() => undefined);
  return run;
}
