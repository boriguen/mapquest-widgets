/**
 * Where files from public/ are served. The Next.js app serves them from the site root; the static API-response embed
 * (embed/api-response) ships the few it needs next to its index.html, under whatever base path the host site uses.
 */

let publicAssetBase: string | undefined;

/** Serve public/ files from this absolute URL (ending with a slash) instead of the site root. Call before rendering. */
export function setPublicAssetBase(baseUrl: string) {
  publicAssetBase = baseUrl;
}

/** The URL of a public/ file, such as `brand/mapquest-footer-light.svg`: root-relative unless a base was set. */
export function publicAssetUrl(path: string): string {
  return publicAssetBase ? new URL(path, publicAssetBase).href : `/${path}`;
}
