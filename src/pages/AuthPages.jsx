import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpenCheck, Eye, EyeOff, Sparkles } from 'lucide-react';
import { Brand } from '../components/Brand';
import { useAuth } from '../lib/AuthContext';

function AuthFrame({ title, subtitle, children, footer }) {
  return <div className="auth-screen"><div className="auth-art"><div className="auth-art-top"><Brand /></div><div className="auth-orb orb-one" /><div className="auth-orb orb-two" /><div className="auth-quote"><div className="auth-spark"><Sparkles size={20} /></div><div className="auth-quote-kicker">THE MAGIC OF LEARNING</div><h2>Tri thức là phép thuật mạnh mẽ nhất.</h2><p>Khám phá, luyện tập và bứt phá giới hạn của chính mình cùng Black Clover.</p><div className="auth-quote-foot"><span>✦</span> Learn. Create. Achieve.</div></div><div className="auth-art-bottom">BLACK CLOVER ACADEMY <span>✧</span> 2026</div></div><div className="auth-form-side"><div className="auth-form-wrap"><div className="auth-mobile-brand"><Brand /></div><div className="auth-heading"><div className="eyebrow">WELCOME TO THE GRIMOIRE</div><h1>{title}</h1><p>{subtitle}</p></div>{children}<div className="auth-footer">{footer}</div></div></div></div>;
}

export function LoginPage() {
  const { user, login } = useAuth(); const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' }); const [show, setShow] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  async function submit(e) { e.preventDefault(); setBusy(true); setError(''); try { await login(form); navigate('/'); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  return <AuthFrame title="Chào mừng trở lại!" subtitle="Đăng nhập để tiếp tục hành trình học tập của bạn." footer={<>Chưa có tài khoản? <Link to="/register">Tạo tài khoản miễn phí <ArrowRight size={14} /></Link></>}>
    <form className="auth-form" onSubmit={submit}><label>Email<input type="email" autoComplete="email" required placeholder="you@example.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label>Mật khẩu<div className="password-wrap"><input type={show ? 'text' : 'password'} autoComplete="current-password" required placeholder="Nhập mật khẩu" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /><button type="button" onClick={() => setShow(!show)}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>{error && <div className="error-banner">{error}</div>}<button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'} <ArrowRight size={17} /></button></form>
    <div className="demo-note"><BookOpenCheck size={17} /><div><strong>Muốn xem thử workspace?</strong><span>Tài khoản mẫu có trong README của dự án.</span></div></div>
  </AuthFrame>;
}

export function RegisterPage() {
  const { user, register } = useAuth(); const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'STUDENT' }); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  async function submit(e) { e.preventDefault(); setBusy(true); setError(''); try { await register(form); navigate('/'); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  return <AuthFrame title="Tạo tài khoản mới" subtitle="Gia nhập học viện và bắt đầu tạo nên phép màu của riêng bạn." footer={<>Đã có tài khoản? <Link to="/login">Đăng nhập <ArrowRight size={14} /></Link></>}>
    <form className="auth-form" onSubmit={submit}><label>Họ và tên<input required minLength={2} maxLength={80} placeholder="Tên hiển thị của bạn" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><label>Email<input type="email" required placeholder="you@example.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label>Mật khẩu<input type="password" minLength={8} required placeholder="Ít nhất 8 ký tự" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label><label>Vai trò<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}><option value="STUDENT">Học sinh</option><option value="TEACHER">Giáo viên</option></select></label>{error && <div className="error-banner">{error}</div>}<button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'} <ArrowRight size={17} /></button></form>
  </AuthFrame>;
}
