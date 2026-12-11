import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import WorkspaceShell from "../components/WorkspaceShell.jsx";

export default function Register() {
  const [form, setForm] = useState({ companyName: "", companyEmail: "", subdomain: "", adminName: "", adminEmail: "", password: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: name === "subdomain" ? value.toLowerCase().replace(/[^a-z0-9-]/g, "") : value }));
  };

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const { data } = await api.post("/api/public/register", form);
      setMessage(data.message);
      setTimeout(() => {
        window.location.assign(`http://${data.tenant.subdomain}.localhost:5173/login`);
      }, 900);
    } catch (err) {
      setError(err.response?.data?.message || "Registration failed. Check that the API and MongoDB are running.");
    } finally { setBusy(false); }
  }

  return (
    <WorkspaceShell>
      <section className="auth-wrap">
        <div className="eyebrow">GET STARTED</div>
        <h1>Create your company workspace</h1>
        <p className="muted">Your company gets its own subdomain, database and branded workspace.</p>
        <form className="panel form-grid" onSubmit={submit}>
          <label>Company name<input name="companyName" value={form.companyName} onChange={update} required minLength="2" placeholder="Acme Technologies" /></label>
          <label>Company email<input name="companyEmail" type="email" value={form.companyEmail} onChange={update} required placeholder="hello@company.com" /></label>
          <label>Workspace subdomain<div className="domain-input"><input name="subdomain" value={form.subdomain} onChange={update} required minLength="3" placeholder="acme" /><span>.localhost</span></div></label>
          <div className="two-col">
            <label>Admin full name<input name="adminName" value={form.adminName} onChange={update} required placeholder="Your name" /></label>
            <label>Admin email<input name="adminEmail" type="email" value={form.adminEmail} onChange={update} required placeholder="admin@company.com" /></label>
          </div>
          <label>Password<input name="password" type="password" value={form.password} onChange={update} required minLength="10" placeholder="At least 10 characters" /></label>
          {error && <div className="alert error">{error}</div>}
          {message && <div className="alert success">{message}</div>}
          <button disabled={busy}>{busy ? "Creating workspace…" : "Create workspace"}</button>
          <p className="form-foot">Already registered? <Link to="/login">Sign in</Link></p>
        </form>
      </section>
    </WorkspaceShell>
  );
}
