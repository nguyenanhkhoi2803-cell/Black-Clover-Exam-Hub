import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownToLine, Bookmark, BookOpen, Clock3, Eye, Filter, Search, Star } from 'lucide-react';
import { api, downloadFile } from '../lib/api';
import { Badge, EmptyState, ErrorBanner, Loading, PageTitle, SearchBox } from '../components/Ui';

const subjects = ['Tất cả môn', 'Toán', 'Ngữ văn', 'Tiếng Anh', 'Vật lí', 'Hóa học', 'Sinh học', 'Lịch sử', 'Địa lí', 'Tin học', 'GDCD', 'GDQP-AN'];
const examTypes = { ON_TAP: 'Ôn tập', TRAC_NGHIEM: 'Trắc nghiệm', TU_LUAN: 'Tự luận', KET_HOP: 'Kết hợp', MINH_HOA: 'Đề minh họa' };
export default function LibraryPage() {
  const [data, setData] = useState(null); const [q, setQ] = useState(''); const [subject, setSubject] = useState('Tất cả môn'); const [grade, setGrade] = useState(''); const [semester, setSemester] = useState(''); const [examType, setExamType] = useState(''); const [difficulty, setDifficulty] = useState(''); const [sort, setSort] = useState('newest'); const [view, setView] = useState('discover'); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busyId, setBusyId] = useState(''); const [savedIds, setSavedIds] = useState([]);
  async function load() {
    setError('');
    try {
      if (view === 'saved') {
        const result = await api('/library/saved');
        setData({ exams: result.exams || [], total: result.exams?.length || 0 });
      } else {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim()); if (subject !== 'Tất cả môn') params.set('subject', subject); if (grade) params.set('grade', grade); if (semester) params.set('semester', semester); if (examType) params.set('examType', examType); if (difficulty) params.set('difficulty', difficulty); params.set('sort', sort);
        setData(await api(`/library?${params}`));
      }
    } catch (e) { setError(e.message); }
  }
  async function loadSavedIds() { try { const result = await api('/library/saved'); setSavedIds((result.exams || []).map(e => e.id)); } catch { /* Session errors are reported by page actions. */ } }
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, subject, grade, semester, examType, difficulty, sort, view]);
  useEffect(() => { loadSavedIds(); }, []);
  async function save(id) {
    setBusyId(id); setError(''); setNotice('');
    try { const result = await api(`/library/${id}/save`, { method: 'POST', body: {} }); setSavedIds(ids => result.saved ? [...ids, id] : ids.filter(x => x !== id)); setNotice(result.saved ? 'Đã lưu đề vào bộ sưu tập.' : 'Đã bỏ đề khỏi bộ sưu tập.'); if (view === 'saved') await load(); }
    catch (e) { setError(e.message); } finally { setBusyId(''); }
  }
  async function download(id, format = 'pdf') { try { await downloadFile(`/exams/${id}/export/${format}`, `black-clover-${id}.${format}`); } catch (e) { setError(e.message); } }
  return <><PageTitle eyebrow="COMMUNITY GRIMOIRE" title="Thư viện đề thi" description="Khám phá, lưu lại và chia sẻ những bộ đề hữu ích từ cộng đồng học tập." action={<div className="library-counter"><BookOpen size={17} /><strong>{data?.total ?? '—'}</strong><span>{view === 'saved' ? 'đề đã lưu' : 'đề công khai'}</span></div>} />
    <section className="library-hero"><div><div className="welcome-tag"><Star size={13} /> COMMUNITY PICKS</div><h2>Tri thức sẽ nhân lên khi được sẻ chia.</h2><p>Tìm đề theo môn học, khối lớp và chủ đề bạn đang ôn tập.</p></div><div className="library-hero-seal"><Bookmark size={29} /><span>SHARE<br />KNOWLEDGE</span></div></section>
    <div className="tab-switch library-tabs"><button className={view === 'discover' ? 'active' : ''} onClick={() => setView('discover')}>Khám phá đề</button><button className={view === 'saved' ? 'active' : ''} onClick={() => setView('saved')}>Đề đã lưu ({savedIds.length})</button></div>
    {view === 'discover' && <div className="library-filters"><SearchBox value={q} onChange={setQ} placeholder="Tìm tên đề, môn học hoặc chủ đề..." /><select value={subject} onChange={e => setSubject(e.target.value)}>{subjects.map(s => <option key={s}>{s}</option>)}</select><select value={grade} onChange={e => setGrade(e.target.value)}><option value="">Tất cả khối</option>{Array.from({ length: 7 }, (_, i) => i + 6).map(g => <option value={g} key={g}>Lớp {g}</option>)}</select><select value={semester} onChange={e => setSemester(e.target.value)}><option value="">Mọi học kỳ</option><option value="HK1">Học kỳ I</option><option value="HK2">Học kỳ II</option><option value="ALL">Cả năm</option></select><select value={examType} onChange={e => setExamType(e.target.value)}><option value="">Mọi dạng đề</option>{Object.entries(examTypes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><select value={difficulty} onChange={e => setDifficulty(e.target.value)}><option value="">Mọi mức độ</option><option value="EASY">Cơ bản</option><option value="MEDIUM">Trung bình</option><option value="HARD">Nâng cao</option></select><select value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Mới nhất</option><option value="popular">Phổ biến</option><option value="rating">Đánh giá</option></select></div>}
    {error && <ErrorBanner message={error} onRetry={load} />}{notice && <div className="success-banner">{notice}</div>}
    {!data && !error ? <Loading /> : data?.exams?.length ? <div className="library-grid">{data.exams.map((exam, i) => <article className="exam-card" key={exam.id}><div className={`exam-card-art art-${i % 4}`}><div className="art-seal"><BookOpen size={24} /></div><div className="art-glyph">✧</div><div className="art-bottom-label">BLACK CLOVER · EXAM FILE</div><Badge tone={exam.difficulty === 'HARD' ? 'gold' : 'violet'}>{exam.difficulty === 'HARD' ? 'Nâng cao' : exam.difficulty === 'EASY' ? 'Cơ bản' : 'Trung bình'}</Badge></div><div className="exam-card-body"><div className="exam-card-meta"><span>{exam.subject}</span><span>·</span><span>Lớp {exam.grade || '—'}</span><span>·</span><span>{exam.semester === 'HK1' ? 'HK I' : exam.semester === 'HK2' ? 'HK II' : exam.semester === 'ALL' ? 'Cả năm' : '—'}</span></div><h3>{exam.title}</h3><p>{exam.description || exam.topic || 'Bộ đề được chia sẻ từ cộng đồng Black Clover.'}</p><div className="exam-card-tags"><Badge>{examTypes[exam.examType] || 'Đề thi'}</Badge></div><div className="exam-card-stats"><span><BookOpen size={14} />{exam._count?.questions ?? 0} câu</span><span><Eye size={14} />{exam.viewCount || 0} xem</span><span><ArrowDownToLine size={14} />{exam.downloadCount || 0} tải</span><span><Star size={14} />{exam.avgRating ?? '—'}</span></div><div className="exam-card-author"><div className="avatar avatar-small">{exam.creator?.name?.slice(0, 1) || 'B'}</div><span>{exam.creator?.name || 'Black Clover'}</span><span className="card-date">{exam.publishedAt ? new Date(exam.publishedAt).toLocaleDateString('vi-VN') : ''}</span></div><div className="exam-card-actions"><Link to={`/exams/${exam.id}`} className="button button-outline button-small">Xem đề <Eye size={14} /></Link><button className={`icon-button ${savedIds.includes(exam.id) ? 'is-saved' : ''}`} disabled={busyId === exam.id} title={savedIds.includes(exam.id) ? 'Bỏ lưu đề' : 'Lưu đề'} onClick={() => save(exam.id)}><Bookmark size={17} fill={savedIds.includes(exam.id) ? 'currentColor' : 'none'} /></button><button className="icon-button" title="Tải PDF" onClick={() => download(exam.id)}><ArrowDownToLine size={17} /></button></div></div></article>)}</div> : <EmptyState icon={Filter} title={view === 'saved' ? 'Chưa có đề nào được lưu' : 'Chưa tìm thấy đề phù hợp'} description={view === 'saved' ? 'Khi bạn đánh dấu lưu một đề trong thư viện, đề đó sẽ xuất hiện tại đây.' : 'Thử đổi từ khóa hoặc bỏ bớt bộ lọc để xem thêm đề thi.'} />}
  </>;
}
