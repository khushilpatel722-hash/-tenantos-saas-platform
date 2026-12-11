import { Tenant } from "../models/master/Tenant.js";
import { getTenantConnection } from "../services/tenantConnections.js";
import { getTenantKeyFromHost } from "../utils/subdomain.js";

export async function resolveTenant(req, res, next) {
  try {
    // In local development the API is called at localhost:5000, while the browser
    // page is tenant-a.localhost:5173. Use the browser Origin as the routing hint
    // when present; JWT tenant claims are still checked against this resolved tenant.
    // In production, route wildcard tenant hosts to the API and preserve the Host header.
    let routingHost = req.get("host");
    const origin = req.get("origin");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        if (originUrl.hostname.endsWith(".localhost") || originUrl.hostname.endsWith(`.${process.env.ROOT_DOMAIN || "localhost"}`)) {
          routingHost = originUrl.host;
        }
      } catch {
        return res.status(400).json({ message: "Invalid request origin." });
      }
    }
    const tenantKey = getTenantKeyFromHost(routingHost);
    if (!tenantKey) {
      return res.status(400).json({ message: "A valid tenant subdomain is required." });
    }

    const tenant = await Tenant.findOne({ subdomain: tenantKey }).lean();
    if (!tenant) return res.status(404).json({ message: "This workspace was not found." });
    if (tenant.status !== "active") {
      return res.status(403).json({ message: "This workspace is currently suspended." });
    }

    req.tenant = tenant;
    req.tenantDb = await getTenantConnection(tenant.databaseName);
    next();
  } catch (error) {
    next(error);
  }
}
