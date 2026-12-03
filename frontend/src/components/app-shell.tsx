import { Dna } from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { navigation } from "../navigation";

export function AppShell() {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const current = navigation.find((item) => item.path === normalizedPath);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/" aria-label="BioSeqAI 首页">
          <span className="brand-mark"><Dna aria-hidden="true" size={20} /></span>
          BioSeqAI
        </Link>
        <nav className="sidebar-nav" aria-label="主导航">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} end to={path} className="nav-item">
              <Icon aria-hidden="true" size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <span>工作台</span>
          <span aria-hidden="true">/</span>
          <strong>{current?.label ?? "页面不存在"}</strong>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
