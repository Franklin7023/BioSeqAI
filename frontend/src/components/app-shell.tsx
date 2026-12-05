import { Link, NavLink, Outlet, useLocation } from "react-router";
import { navigation } from "../navigation";
import { BrandWordmark } from "./brand-wordmark";
import { DnaHelix } from "./dna-helix";
import { DotGrid } from "./dot-grid";
import { GradientWaves } from "./gradient-waves";

export function AppShell() {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const current = navigation.find((item) => item.path === normalizedPath);

  return (
    <div className="app-shell">
      <GradientWaves />
      <DotGrid />
      <aside className="sidebar">
        <Link className="brand" to="/" aria-label="BioSeqAI 首页">
          <BrandWordmark />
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
      <div className="app-main" data-page={current?.path}>
        <header className="topbar">
          <span>工作台</span>
          <span aria-hidden="true">/</span>
          <strong>{current?.label ?? "页面不存在"}</strong>
          <DnaHelix />
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
