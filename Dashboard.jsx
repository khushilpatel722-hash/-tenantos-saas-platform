import { useEffect, useState } from "react";
import { Building2, Users, LogOut, Plus, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import { useTenant } from "../context/TenantContext.jsx";

export default function Dashboard() {
  const { tenant } = useTenant();
  const [user, setUser] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem("tenantos_user") || "null"); } catch { return null; }
  });
  const [employees, setEmployees] = useState([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  async function load() {
    try {
      const [me, list] = await Promise.all([api.get("/api/auth/me"), api.get("/api/employees")]);
      setUser(me.data.user); setEmployees(list.data.employees);
    } catch (err) {
      sessionStorage.removeItem("tenantos_token");
      navigate("/login");
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function addEmployee(event) {
    event.preventDefault(); setError("");
    try {
      await api.post("/api/employees", { fullName: name, email });
      setName(""); setEmail(""); await load();
    } catch (err) { setError(err.response?.data?.message || "Could not add employee."); }
  }

  function logout() {
    sessionStorage.removeItem("tenantos_token");
    sessionStorage.removeItem("tenantos_user");
    navigate("/login");
  }

  if (loading) return <div className="center-state">Loading your workspace…</div>;

  return (
    <main className="dashboard">
      <header className="dash-header">
        <div className="brand-lockup"><div className="brand-mark"><Building2 size={20}/></div><div><strong>{tenant?.branding?.displayName || tenant?.name}</strong><span>{tenant?.subdomain}.localhost</span></div></div>
        <button className="button-quiet" onClick={logout}><LogOut size={16}/> Sign out</button>
      </header>
      <section className="welcome">
        <div><div className="eyebrow">COMPANY WORKSPACE</div><h1>Good to see you, {user?.fullName?.split(" ")[0] || "there"}.</h1><p className="muted">Your tenant workspace is active and isolated.</p></div>
        <div className="role-chip"><ShieldCheck size={15}/> {user?.role?.replace("_", " ")}</div>
      </section>
      <section className="stat-grid">
        <article className="stat-card"><span className="stat-icon"><Users size={19}/></span><p>Total employees</p><strong>{employees.length}</strong><small>Records in this workspace</small></article>
        <article className="stat-card"><span className="stat-icon"><Building2 size={19}/></span><p>Tenant database</p><strong className="stat-word">Isolated</strong><small>Tenant-specific connection</small></article>
      </section>
      <section className="content-grid">
        <article className="panel">
          <div className="section-heading"><div><h2>Employees</h2><p className="muted">Only records belonging to this company.</p></div></div>
          {user?.role === "company_admin" && <form className="inline-form" onSubmit={addEmployee}><input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Employee name"/><input value={email} onChange={(e) => setEmail(e.target.value)} required type="email" placeholder="Employee email"/><button aria-label="Add employee"><Plus size={17}/></button></form>}
          {error && <div className="alert error">{error}</div>}
          {employees.length === 0 ? <div className="empty-state">No employees yet. Add the first employee to this workspace.</div> :
            <div className="employee-list">{employees.map((employee) => <div className="employee-row" key={employee._id}><div className="avatar">{employee.fullName.slice(0,1).toUpperCase()}</div><div><strong>{employee.fullName}</strong><span>{employee.email}</span></div><small>{employee.department}</small></div>)}</div>}
        </article>
        <aside className="panel tenant-card"><div className="eyebrow">TENANT DETAILS</div><h2>{tenant?.name}</h2><p className="muted">Workspace identifier</p><code>{tenant?.subdomain}</code><div className="tenant-status"><span/> Active tenant</div><div className="security-note"><ShieldCheck size={18}/><span>API requests are checked against your tenant identity before tenant data is returned.</span></div></aside>
      </section>
    </main>
  );
}
