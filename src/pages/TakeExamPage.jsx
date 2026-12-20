import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2, Clock3, Flag, Save, Send } from 'lucide-react';
import { api } from '../lib/api';
import { ErrorBanner, Loading } from '../components/Ui';

function formatTime(seconds) { const safe = Math.max(0, seconds); return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`; }
export default function TakeExamPage() {
  const { code } = useParams(); const navigate = useNavigate(); const [info, setInfo] = useState(null); const [attempt, setAttempt] = useState(null); const [answers, setAnswers] = useState({}); const [starting, setStarting] = useState(false); const [submitting, setSubmitting] = useState(false); const [error, setError] = useState(''); const [savedAt, setSavedAt] = useState(null); const [remaining, setRemaining] = useState(null); const [active, setActive] = useState(0); const [autosaveError, setAutosaveError] = useState(''); const submitLock = useRef(false); const initial = useRef(true);
  const isDirectExam = code.startsWith('exam-'); const identifier = isDirectExam ? code.slice(5) : code;
  async function start() { setStarting(true); setError(''); try { const result = isDirectExam ? await api(`/exams/${identifier}/start`, { method: 'POST', body: {} }) : await api(`/assignments/${identifier}/start`, { method: 'POST', body: {} }); setInfo(result.exam); setAttempt(result.attempt); setAnswers(result.attempt.answers || {}); } catch (e) { setError(e.message); } finally { setStarting(false); } }
  useEffect(() => { start(); }, [code]);
  useEffect(() => {
    if (!attempt?.deadlineAt) return;
    const tick = () => setRemaining(Math.max(0, Math.floor((new Date(attempt.deadlineAt).getTime() - Date.now()) / 1000)));
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t);
  }, [attempt?.deadlineAt]);
  useEffect(() => {
    if (!attempt || initial.current) { initial.current = false; return; }
    const t = setTimeout(async () => {
      try { await api(`/attempts/${attempt.id}/answers`, { method: 'PATCH', body: { answers } }); setSavedAt(new Date()); setAutosaveError(''); }
      catch (e) { setAutosaveError(e.message); }
    }, 650);
    return () => clearTimeout(t);
  }, [answers, attempt?.id]);
  async function submit(auto = false) {
    if (!attempt || submitLock.current) return;
    if (!auto && !window.confirm('Bạn chắc chắn muốn nộp bài? Sau khi nộp sẽ không thể chỉnh sửa câu trả lời.')) return;
    submitLock.current = true; setSubmitting(true); setError('');
    try { await api(`/attempts/${attempt.id}/answers`, { method: 'PATCH', body: { answers } }); const result = await api(`/attempts/${attempt.id}/submit`, { method: 'POST', body: {} }); navigate(`/results?attempt=${attempt.id}`, { replace: true, state: { justSubmitted: true, result: result.attempt } }); }
    catch (e) { setError(e.message); submitLock.current = false; setSubmitting(false); }
  }
  useEffect(() => { if (remaining === 0 && attempt && !submitting) submit(true); }, [remaining, attempt?.id]);
  const answeredCount = useMemo(() => Object.values(answers).filter(a => Array.isArray(a) ? a.length > 0 : String(a ?? '').trim().length > 0).length, [answers]);
  if (!info && !error) return <Loading label="Đang tải đề thi..." />;
  if (!info) return <div className="take-error-wrap"><ErrorBanner message={error} /><button className="button button-outline" onClick={() => navigate('/library')}>Quay lại thư viện</button></div>;
  const current = info.questions[active];
  function setAnswer(id, value) { setAnswers(prev => ({ ...prev, [id]: value })); }
  function questionInput(q) {
    if (q.type === 'SINGLE' || q.type === 'TRUE_FALSE') return <div className="take-options">{(q.options || (q.type === 'TRUE_FALSE' ? [{ id: 'Đúng', text: 'Đúng' }, { id: 'Sai', text: 'Sai' }] : [])).map((o, i) => <label key={i} className={`take-option ${answers[q.id] === o.id ? 'chosen' : ''}`}><input type="radio" name={q.id} checked={answers[q.id] === o.id} onChange={() => setAnswer(q.id, o.id)} /><span className="option-bullet">{o.id || String.fromCharCode(65 + i)}</span><span>{o.text ?? o.label ?? String(o)}</span></label>)}</div>;
    if (q.type === 'MULTIPLE') return <div className="take-options">{(q.options || []).map((o, i) => { const value = answers[q.id] || []; return <label key={i} className={`take-option ${value.includes(o.id) ? 'chosen' : ''}`}><input type="checkbox" checked={value.includes(o.id)} onChange={e => setAnswer(q.id, e.target.checked ? [...value, o.id] : value.filter(x => x !== o.id))} /><span className="option-bullet">{o.id || String.fromCharCode(65 + i)}</span><span>{o.text ?? o.label ?? String(o)}</span></label>; })}</div>;
    if (q.type === 'ESSAY') return <textarea className="answer-textarea" rows="8" value={answers[q.id] || ''} onChange={e => setAnswer(q.id, e.target.value)} placeholder="Nhập câu trả lời của bạn tại đây..." />;
    if (q.type === 'MATCHING') return <textarea className="answer-textarea" rows="4" value={typeof answers[q.id] === 'string' ? answers[q.id] : JSON.stringify(answers[q.id] || {}, null, 2)} onChange={e => { try { setAnswer(q.id, JSON.parse(e.target.value)); } catch { setAnswer(q.id, e.target.value); } }} placeholder='Nhập ghép cặp theo dạng JSON, ví dụ {"A":"1","B":"2"}' />;
    return <input className="answer-short-input" value={answers[q.id] || ''} onChange={e => setAnswer(q.id, e.target.value)} placeholder="Nhập câu trả lời..." />;
  }
  return <div className="take-screen"><header className="take-header"><div className="take-brand"><div className="brand-mark">✧</div><div><strong>BLACK CLOVER</strong><small>EXAM MODE</small></div></div><div className="take-header-title"><strong>{info.title}</strong><small>{info.questions.length} câu hỏi · {info.durationMin} phút</small></div><div className={`timer-box ${remaining <= 60 ? 'timer-danger' : ''}`}><Clock3 size={18} /><div><strong>{formatTime(remaining ?? 0)}</strong><small>THỜI GIAN CÒN LẠI</small></div></div></header>
    <div className="take-progress"><div style={{ width: `${(answeredCount / Math.max(1, info.questions.length)) * 100}%` }} /></div>
    <div className="take-layout"><aside className="take-sidebar"><div className="take-side-title"><span>TIẾN ĐỘ LÀM BÀI</span><strong>{answeredCount}/{info.questions.length}</strong></div><div className="question-navigator">{info.questions.map((q, i) => <button key={q.id} onClick={() => setActive(i)} className={`${active === i ? 'active' : ''} ${String(answers[q.id] ?? '').trim() || (Array.isArray(answers[q.id]) && answers[q.id].length) ? 'done' : ''}`}>{i + 1}</button>)}</div><div className="take-side-legend"><span><i className="legend-current" />Đang xem</span><span><i className="legend-done" />Đã trả lời</span><span><i className="legend-empty" />Chưa làm</span></div><div className="autosave-state"><Save size={14} />{autosaveError ? <span className="text-danger">Chưa lưu: {autosaveError}</span> : savedAt ? `Đã lưu ${savedAt.toLocaleTimeString('vi-VN')}` : 'Đang đồng bộ câu trả lời...'}</div></aside>
      <main className="take-question-area"><div className="take-question-card"><div className="take-question-meta"><span className="question-pill">CÂU {active + 1} / {info.questions.length}</span><span>{current.points} điểm</span></div><h1>{current.prompt}</h1>{current.imageUrl && <img className="question-image-preview" src={current.imageUrl} alt="Hình minh họa câu hỏi" />}{questionInput(current)}<div className="take-question-footer"><button className="button button-outline" disabled={active === 0} onClick={() => setActive(active - 1)}>Câu trước</button><button className="button button-primary" onClick={() => setActive(Math.min(info.questions.length - 1, active + 1))}>{active === info.questions.length - 1 ? 'Đến câu cuối' : 'Câu tiếp theo'}</button></div></div><div className="take-bottom-actions"><div className="take-warning"><AlertTriangle size={15} /> Bài làm tự lưu. Hệ thống tự động nộp khi hết thời gian.</div><button className="button button-submit" onClick={() => submit(false)} disabled={submitting}>{submitting ? 'Đang nộp...' : <><Send size={16} /> Nộp bài kiểm tra</>}</button></div></main></div>
  </div>;
}
