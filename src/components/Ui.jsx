import React from 'react';
import { LoaderCircle, Search, Sparkles } from 'lucide-react';

export function PageTitle({ eyebrow, title, description, action }) {
  return <div className="page-title-row">
    <div><div className="eyebrow">{eyebrow || 'BLACK CLOVER ACADEMY'}</div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {action && <div className="page-title-action">{action}</div>}
  </div>;
}
export function Loading({ label = 'Đang tải dữ liệu...' }) { return <div className="loading-state"><LoaderCircle className="spin" size={22} />{label}</div>; }
export function EmptyState({ icon: Icon = Sparkles, title, description, action }) { return <div className="empty-state"><div className="empty-icon"><Icon size={26} /></div><h3>{title}</h3><p>{description}</p>{action}</div>; }
export function ErrorBanner({ message, onRetry }) { return <div className="error-banner"><span>{message}</span>{onRetry && <button className="text-button" onClick={onRetry}>Thử lại</button>}</div>; }
export function SearchBox({ value, onChange, placeholder = 'Tìm kiếm...' }) { return <div className="search-box"><Search size={17} /><input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} /></div>; }
export function Modal({ title, children, onClose }) { return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose?.()}><div className="modal-panel"><div className="modal-heading"><h3>{title}</h3><button className="icon-button" onClick={onClose}>×</button></div>{children}</div></div>; }
export function StatCard({ label, value, icon: Icon, note, tone = 'violet' }) { return <div className="stat-card"><div className={`stat-icon ${tone}`}>{Icon && <Icon size={20} />}</div><div><div className="stat-label">{label}</div><div className="stat-value">{value ?? '—'}</div>{note && <div className="stat-note">{note}</div>}</div></div>; }
export function Badge({ children, tone = 'violet' }) { return <span className={`badge badge-${tone}`}>{children}</span>; }
