import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import { useTenant } from "../context/TenantContext.jsx";
import WorkspaceShell from "../components/WorkspaceShell.jsx";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { tenant } = useTenant();

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const { data } = await api.post("/api/auth/login", { email, password });
      sessionStorage.setItem("tenantos_token", data.token);
      sessionStorage.setItem("tenantos_user", JSON.stringify(data.user));
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to sign in.");
    } finally { setBusy(false); }
  }

  return (
    <WorkspaceShell>
      <section className="auth-wrap narrow">
        <div className="eyebrow">WELCOME BACK</div>
        <h1>Sign in to {tenant?.branding?.displayName || tenant?.name || "your workspace"}</h1>
        <p className="muted">Use your company account to continue.</p>
        <form className="panel form-grid" onSubmit={submit}>
          <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@company.com" /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Your password" /></label>
          {error && <div className="alert error">{error}</div>}
          <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <p className="form-foot">New company? <Link to="/register">Create a workspace</Link></p>
        </form>
      </section>
    </WorkspaceShell>
  );
}
