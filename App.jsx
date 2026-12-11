import { Navigate, Route, Routes } from "react-router-dom";
import { useTenant } from "./context/TenantContext.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";

function TenantGate({ children }) {
  const { loading, error } = useTenant();
  if (loading) return <div className="center-state">Resolving your workspace…</div>;
  if (error) return <div className="center-state"><div><h2>Workspace unavailable</h2><p>{error}</p><a href="http://localhost:5173/register">Register a workspace</a></div></div>;
  return children;
}

function Protected({ children }) {
  if (!sessionStorage.getItem("tenantos_token")) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      {/* Registration is intentionally available on the root localhost host. */}
      <Route path="/register" element={<Register/>}/>
      <Route path="*" element={
        <TenantGate>
          <Routes>
            <Route path="/login" element={<Login/>}/>
            <Route path="/dashboard" element={<Protected><Dashboard/></Protected>}/>
            <Route path="*" element={<Navigate to="/login" replace/>}/>
          </Routes>
        </TenantGate>
      }/>
    </Routes>
  );
}
