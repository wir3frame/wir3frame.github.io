// BX talks to the rules only through bxapi's HTTP API. A Transport carries the requests: LocalTransport
// runs bxapi in a worker in this page, RemoteTransport sends them to a hosted bxapi. BxApi is the typed
// client on top: call("send_command", {path, query, body}) returns that operation's response type.
import { OPERATIONS, type OperationId, type Operations, type Problem } from "./bxapi";

export type * from "./bxapi";

export type Role = "player" | "referee";

export interface ApiRequest {
  method: string;
  /** The path with its parameters filled in, like /v1/sessions/ses_.../view. */
  path: string;
  /** The URL-encoded query string, without "?". */
  query: string;
  body?: string;
  role: Role;
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface Transport {
  request(req: ApiRequest): Promise<ApiResponse>;
}

/**
 * How far the engine has got while it boots: the bytes of its files downloaded so far (the first and
 * longest step on a first visit), then each step after. See LocalTransport.onProgress.
 */
export type BootProgress = { step: "download"; loaded: number; total: number } | { step: "storage" | "packages" | "unpack" | "import" | "start" };

export interface EngineInfo {
  python: string;
  pydantic: string;
  pyodide: string;
  osrlib: string;
  bxapi: string;
  timings: Record<string, number>;
}

/** bxapi answered with an error: `problem` is its RFC 9457 problem document. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: Problem,
    readonly operation: OperationId,
  ) {
    super(`${operation}: ${problem.code}: ${problem.detail}`);
  }
}

type Op<K extends OperationId> = Operations[K];
type Optional<T> = {} extends T ? { [P in keyof T]?: T[P] } | undefined : T;
/** The arguments of an operation: `path` and `body` when it has them, an optional `query`, and the role. */
export type CallArgs<K extends OperationId> = ({} extends Op<K>["path"] ? { path?: Op<K>["path"] } : { path: Op<K>["path"] }) &
  { query?: Optional<Op<K>["query"]>; role?: Role } &
  (Op<K> extends { body: infer B } ? { body: B } : { body?: never });

type ArgsParam<K extends OperationId> = {} extends Op<K>["path"]
  ? Op<K> extends { body: unknown }
    ? [args: CallArgs<K>]
    : [args?: CallArgs<K>]
  : [args: CallArgs<K>];

/**
 * Parse JSON without losing large integers. Save documents carry the dice generator's state as 128-bit
 * integers, which a plain JSON.parse rounds to floats, so a save that passed through it would no longer
 * import. Integers beyond 2^53 become BigInts (only those fields; the types still say number).
 */
export function parseJson(text: string): unknown {
  return JSON.parse(text, (_key, value: unknown, context?: { source?: string }) =>
    typeof value === "number" && !Number.isSafeInteger(value) && /^-?\d+$/.test(context?.source ?? "")
      ? BigInt(context!.source!)
      : value,
  );
}

/** Stringify JSON, writing BigInts back as exact integers. */
export function stringifyJson(value: unknown, space?: number): string {
  return JSON.stringify(value, (_key, v: unknown) => (typeof v === "bigint" ? JSON.rawJSON(v.toString()) : v), space);
}

/** Encode a query the way bxapi's own test client does: repeated keys for lists, lowercase booleans. */
export function encodeQuery(query: Record<string, unknown> | undefined): string {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    for (const item of Array.isArray(v) ? v : [v]) {
      if (item === undefined || item === null) continue;
      out.append(k, String(item));
    }
  }
  return out.toString();
}

export class BxApi {
  constructor(
    readonly transport: Transport,
    /** The role requests use unless they name one. Play uses "player"; the editor and debug tools "referee". */
    public role: Role = "player",
  ) {}

  async call<K extends OperationId>(operation: K, ...[args]: ArgsParam<K>): Promise<Op<K>["response"]> {
    const [method, template] = OPERATIONS[operation];
    const a = (args ?? {}) as { path?: Record<string, string>; query?: Record<string, unknown>; body?: unknown; role?: Role };
    const path = template.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = a.path?.[name];
      if (value === undefined) throw new Error(`${operation}: missing path parameter ${name}`);
      return encodeURIComponent(value);
    });
    const res = await this.transport.request({
      method,
      path,
      query: encodeQuery(a.query),
      body: a.body === undefined ? undefined : stringifyJson(a.body),
      role: a.role ?? this.role,
    });
    const data = res.body ? parseJson(res.body) : null;
    if (res.status >= 400) throw new ApiError(res.status, data as Problem, operation);
    return data as Op<K>["response"];
  }
}

/** Sends requests to a hosted bxapi. Each role has its own API key. */
export class RemoteTransport implements Transport {
  constructor(
    private baseUrl: string,
    private keys: Partial<Record<Role, string>>,
  ) {}

  async request(req: ApiRequest): Promise<ApiResponse> {
    const headers: Record<string, string> = {};
    const key = this.keys[req.role];
    if (key) headers.authorization = `Bearer ${key}`;
    if (req.body !== undefined) headers["content-type"] = "application/json";
    const url = `${this.baseUrl.replace(/\/$/, "")}${req.path}${req.query ? `?${req.query}` : ""}`;
    const res = await fetch(url, { method: req.method, headers, body: req.body });
    return { status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() };
  }
}
