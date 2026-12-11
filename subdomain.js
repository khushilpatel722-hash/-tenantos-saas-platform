import { env } from "../config/env.js";

const RESERVED = new Set(["www", "api", "admin", "localhost"]);

export function getTenantKeyFromHost(hostHeader = "") {
  const hostname = String(hostHeader).split(",")[0].trim().toLowerCase().split(":")[0];
  if (!hostname) return null;

  // Local development: tenant-a.localhost
  if (hostname.endsWith(".localhost")) {
    const label = hostname.slice(0, -".localhost".length);
    return isValidTenantKey(label) ? label : null;
  }

  const root = env.rootDomain.toLowerCase();
  if (hostname === root || !hostname.endsWith(`.${root}`)) return null;

  const prefix = hostname.slice(0, -(root.length + 1));
  // Only one-level tenant subdomains are supported in this phase.
  if (prefix.includes(".")) return null;
  return isValidTenantKey(prefix) ? prefix : null;
}

export function isValidTenantKey(value) {
  return typeof value === "string" &&
    /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(value) &&
    !RESERVED.has(value);
}
