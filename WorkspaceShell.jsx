import { Building2, ShieldCheck } from "lucide-react";
import { useTenant } from "../context/TenantContext.jsx";

export default function WorkspaceShell({ children }) {
  const { tenant } = useTenant();
  const branding = tenant?.branding || {};
  return (
    <main className="page-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark"><Building2 size={20} /></div>
          <div>
            <strong>{branding.displayName || tenant?.name || "TenantOS"}</strong>
            <span>Business workspace</span>
          </div>
        </div>
        <div className="secure-label"><ShieldCheck size={15} /> Secure workspace</div>
      </header>
      {children}
      <footer>Powered by <strong>TenantOS</strong> · Multi-tenant workspace</footer>
    </main>
  );
}
