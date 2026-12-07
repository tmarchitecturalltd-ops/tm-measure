/**
 * Where the dashboard talks to, and what it says to prove itself.
 *
 * ── The problem ───────────────────────────────────────────────────
 *
 * Six pages each declared the same two localStorage keys and read
 * them their own way: one defaulted the endpoint, one left it
 * blank, one offered a text box, one silently did nothing when it
 * was missing. The consequence was not six bugs but one chore --
 * every person, on every machine, pasting a URL and a secret into
 * a page before anything worked, and finding out which page by
 * trying them.
 *
 * ── Where it lives now ────────────────────────────────────────────
 *
 * Set at build time, with the browser as an override rather than
 * the only home. `NEXT_PUBLIC_TM_ENDPOINT` and
 * `NEXT_PUBLIC_TM_SECRET` are read from the Cloudflare Pages
 * environment, so a new machine or a new person works on first
 * load and nobody keeps a secret in a note.
 *
 * ── What that costs, said plainly ─────────────────────────────────
 *
 * A NEXT_PUBLIC variable is compiled into the JavaScript. Anyone
 * who can load the site can read the secret out of the bundle, so
 * this is not a secret from the site's visitors -- it is a secret
 * from the internet, and what keeps the internet out is Cloudflare
 * Access in front of the whole thing.
 *
 * That is a real trade and worth knowing before leaning on it. It
 * is also not a change in kind: the endpoint URL has been
 * hard-coded in two of these pages all along, and the Apps Script
 * behind it answers anyone holding the secret. If the site ever
 * stops being gated, this has to move to a server that holds the
 * secret and proxies the call -- and the comment is here so that
 * decision is made rather than inherited.
 *
 * The browser override stays for the case the env var is wrong or
 * a second script is being tested, and it wins when set, because
 * the person sitting in front of it knows something the build did
 * not.
 */

export const ENDPOINT_KEY = "tm.architect.endpoint";
export const SECRET_KEY = "tm.architect.secret";

/** Compiled in at build time; empty when nobody set it. */
const BUILT_IN_ENDPOINT = process.env.NEXT_PUBLIC_TM_ENDPOINT ?? "";
const BUILT_IN_SECRET = process.env.NEXT_PUBLIC_TM_SECRET ?? "";

/**
 * The endpoint to use: what this browser was told, or the build's.
 *
 * Safe before hydration -- it answers with the built-in value on
 * the server, where there is no localStorage, which is also the
 * right answer.
 */
export function savedEndpoint(fallback = ""): string {
  if (typeof window === "undefined") return BUILT_IN_ENDPOINT || fallback;
  const local = window.localStorage.getItem(ENDPOINT_KEY);
  return local || BUILT_IN_ENDPOINT || fallback;
}

export function savedSecret(): string {
  if (typeof window === "undefined") return BUILT_IN_SECRET;
  const local = window.localStorage.getItem(SECRET_KEY);
  return local || BUILT_IN_SECRET;
}

/**
 * Remember a value typed by hand, or forget it.
 *
 * Clearing is what returns a browser to the build's own settings,
 * so "forget this" has somewhere to fall back to rather than
 * leaving the page unusable.
 */
export function rememberEndpoint(value: string): void {
  if (typeof window === "undefined") return;
  if (value.trim()) window.localStorage.setItem(ENDPOINT_KEY, value.trim());
  else window.localStorage.removeItem(ENDPOINT_KEY);
}

export function rememberSecret(value: string): void {
  if (typeof window === "undefined") return;
  if (value.trim()) window.localStorage.setItem(SECRET_KEY, value.trim());
  else window.localStorage.removeItem(SECRET_KEY);
}

/** Whether this browser is using its own settings or the build's. */
export function connectionSource(): "browser" | "build" | "none" {
  if (typeof window === "undefined") return BUILT_IN_ENDPOINT ? "build" : "none";
  if (window.localStorage.getItem(ENDPOINT_KEY)) return "browser";
  return BUILT_IN_ENDPOINT ? "build" : "none";
}
