import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, CalendarDays, ChartNoAxesCombined, ChevronLeft, Clover, FilePlus2, FileUp, FolderOpen, GraduationCap, LayoutDashboard, LogOut, Menu, Moon, Search, Settings, ShieldCheck, Sun, Users, X } from 'lucide-react';
import { Brand } from './Brand';
import { useAuth } from '../lib/AuthContext';

const navFor = (role) => {
  const common = [
    { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    { to: '/library', label: 'Thư viện đề thi', icon: BookOpen },
    { to: '/results', label: role === 'STUDENT' ? 'Kết quả của tôi' : 'Kết quả & chấm bài', icon: ChartNoAxesCombined },
  ];
  if (role === 'TEACHER' || role === 'ADMIN') common.splice(1, 0,
    { to: '/create', label: 'Tạo đề thi', icon: FilePlus2 },
    { to: '/upload', label: 'Tải đề lên', icon: FileUp },
    { to: '/classes', label: 'Lớp học', icon: Users },
  );
  else common.splice(1, 0, { to: '/classes', label: 'Lớp học của tôi', icon: Users });
  if (role === 'ADMIN') common.push({ to: '/admin', label: 'Quản trị hệ thống', icon: ShieldCheck });
  return common;
};

export default function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('bc-theme') === 'dark');
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('bc-theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => setMobileOpen(false), [location.pathname]);
  const links = navFor(user?.role || 'STUDENT');
  async function handleLogout() { await logout(); navigate('/login'); }
  return <div className="app-shell">
    {mobileOpen && <button className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><Brand /></div>
      <div className="side-kicker">WORKSPACE</div>
      <nav className="side-nav">
        {links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} /><span>{label}</span>{to === '/create' && <span className="nav-new">+</span>}</NavLink>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="magic-card"><div className="magic-card-orbit"><Clover size={23} /></div><strong>Grow your magic.</strong><span>Mỗi câu hỏi là một bước tiến nhỏ.</span></div>
        <button className="nav-link" onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}<span>{dark ? 'Chế độ sáng' : 'Chế độ tối'}</span></button>
        <div className="profile-mini"><div className="avatar">{user?.name?.slice(0, 1)?.toUpperCase() || 'B'}</div><div className="profile-meta"><strong>{user?.name}</strong><small>{user?.role === 'ADMIN' ? 'Quản trị viên' : user?.role === 'TEACHER' ? 'Giáo viên' : 'Học sinh'}</small></div><button onClick={handleLogout} className="icon-button logout" title="Đăng xuất"><LogOut size={17} /></button></div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Mở menu"><Menu size={21} /></button><div className="breadcrumbs"><span>Workspace</span><span className="crumb-sep">/</span><strong>{links.find(l => l.to === location.pathname)?.label || 'Black Clover'}</strong></div><div className="topbar-right"><div className="topbar-status"><span className="status-dot" />Hệ thống hoạt động</div><div className="topbar-avatar">{user?.name?.slice(0, 1)?.toUpperCase() || 'B'}</div></div></header>
      <div className="page-content"><Outlet /></div>
      <footer className="app-footer"><span>© 2026 Black Clover ExamHub</span><span>Made for curious minds ✦</span></footer>
    </main>
  </div>;
}
