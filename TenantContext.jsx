import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../services/api.js";

const TenantContext = createContext(null);

function getSubdomain() {
  const host = window.location.hostname.toLowerCase();
  if (host.endsWith(".localhost")) return host.slice(0, -".localhost".length);
  const parts = host.split(".");
  return parts.length >= 3 ? parts[0] : null;
}

export function TenantProvider({ children }) {
  const subdomain = getSubdomain();
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(Boolean(subdomain));
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!subdomain) {
      setLoading(false);
      setError("Open this application using your company subdomain, for example tenant-a.localhost:5173.");
      return () => { active = false; };
    }

    api.get("/api/public/branding", {
      headers: { "X-Requested-Host": window.location.host }
    }).then(({ data }) => {
      if (!active) return;
      setTenant(data.tenant);
      setError("");
      const primary = data.tenant?.branding?.primaryColor || "#4f46e5";
      const accent = data.tenant?.branding?.accentColor || "#0f172a";
      document.documentElement.style.setProperty("--brand-primary", primary);
      document.documentElement.style.setProperty("--brand-accent", accent);
      document.title = `${data.tenant?.branding?.displayName || data.tenant?.name || "TenantOS"} · Workspace`;
    }).catch((err) => {
      if (active) setError(err.response?.data?.message || "Unable to load this workspace.");
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [subdomain]);

  const value = useMemo(() => ({ tenant, subdomain, loading, error, setTenant }), [tenant, subdomain, loading, error]);
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant() {
  const value = useContext(TenantContext);
  if (!value) throw new Error("useTenant must be used inside TenantProvider");
  return value;
}
