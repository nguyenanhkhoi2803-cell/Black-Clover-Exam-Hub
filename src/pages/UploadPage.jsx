import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Download, FileImage, FileText, FileUp, ScanText, Sparkles, WandSparkles, ScanLine } from 'lucide-react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import Tesseract from 'tesseract.js';
import { api, downloadFile } from '../lib/api';
import { ErrorBanner, Loading, PageTitle } from '../components/Ui';

GlobalWorkerOptions.workerSrc = pdfWorker;

export default function UploadPage() {
  const navigate = useNavigate(); const [file, setFile] = useState(null); const [docs, setDocs] = useState([]); const [busy, setBusy] = useState(false); const [convertId, setConvertId] = useState(''); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [selected, setSelected] = useState(null); const [editedText, setEditedText] = useState(''); const [savingText, setSavingText] = useState(false); const [ocrBusy, setOcrBusy] = useState(false); const [ocrProgress, setOcrProgress] = useState('');
  async function load() { try { const data = await api('/uploads'); setDocs(data.documents); } catch (e) { setError(e.message); } }
  useEffect(() => { load(); }, []);
  async function upload(e) { e.preventDefault(); if (!file) return; setBusy(true); setError(''); setMessage(''); const form = new FormData(); form.append('file', file); try { const { document } = await api('/uploads', { method: 'POST', body: form }); setFile(null); e.target.reset(); setSelected(document); setEditedText(document.extractedText || ''); setMessage('Đã tải tài liệu lên và xử lý văn bản.'); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  async function runPdfOcr() {
    if (!selected || selected.mimeType !== 'application/pdf') return;
    setOcrBusy(true); setError(''); setOcrProgress('Đang tải PDF...');
    try {
      const response = await api(`/files/${selected.id}/download`, { raw: true });
      const pdf = await getDocument({ data: new Uint8Array(await response.arrayBuffer()) }).promise;
      if (pdf.numPages > 30 && !window.confirm(`Tài liệu có ${pdf.numPages} trang. OCR 30 trang đầu để tránh quá tải trình duyệt?`)) return;
      const pageCount = Math.min(pdf.numPages, 30); let resultText = '';
      for (let pageNo = 1; pageNo <= pageCount; pageNo++) {
        setOcrProgress(`Đang nhận diện trang ${pageNo}/${pageCount}...`);
        const page = await pdf.getPage(pageNo); const viewport = page.getViewport({ scale: 1.55 });
        const canvas = document.createElement('canvas'); const context = canvas.getContext('2d');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: context, viewport }).promise;
        const { data } = await Tesseract.recognize(canvas, 'vie+eng');
        resultText += `\n\n--- Trang ${pageNo} ---\n${data.text || ''}`;
        canvas.width = 0; canvas.height = 0;
      }
      const cleaned = resultText.trim(); setEditedText(cleaned);
      const saved = await api(`/uploads/${selected.id}/text`, { method: 'PATCH', body: { extractedText: cleaned } });
      setSelected(saved.document); setMessage(`OCR hoàn tất ${pageCount} trang. Hãy rà soát lại văn bản nhận diện.`); await load();
    } catch (e) { setError(`OCR PDF chưa hoàn tất: ${e.message}`); }
    finally { setOcrBusy(false); setOcrProgress(''); }
  }
  async function saveText() { if (!selected) return; setSavingText(true); setError(''); try { const data = await api(`/uploads/${selected.id}/text`, { method: 'PATCH', body: { extractedText: editedText } }); setSelected(data.document); setMessage('Đã lưu nội dung đã chỉnh sửa.'); await load(); } catch (e) { setError(e.message); } finally { setSavingText(false); } }
  async function convert(id) { setConvertId(id); setError(''); try { const data = await api(`/uploads/${id}/convert`, { method: 'POST', body: {} }); setMessage(data.warning); navigate(`/exams/${data.exam.id}/edit`); } catch (e) { setError(e.message); } finally { setConvertId(''); } }
  const statusLabel = s => s === 'EXTRACTED' ? 'Đã trích xuất' : s === 'NEEDS_OCR' ? 'Cần OCR / kiểm tra' : s === 'FAILED' ? 'Lỗi trích xuất' : 'Đang xử lý';
  return <><PageTitle eyebrow="DOCUMENT IMPORT" title="Tải đề thi lên" description="Nhập PDF, Word hoặc ảnh. Kiểm tra nội dung trích xuất rồi chuyển thành đề thi nháp." />
    {error && <ErrorBanner message={error} />}{message && <div className="success-banner"><CheckCircle2 size={16} />{message}</div>}
    <div className="upload-layout"><div className="upload-main"><section className="panel upload-drop-panel"><div className="upload-icon-big"><FileUp size={28} /></div><h2>Đưa tài liệu vào Grimoire</h2><p>Hỗ trợ PDF, DOC, DOCX, PNG, JPG. Dung lượng mặc định tối đa 20 MB mỗi tệp.</p><form onSubmit={upload}><label className="file-dropzone"><input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg" onChange={e => setFile(e.target.files?.[0] || null)} /><div className="file-drop-content"><div className="file-drop-icons"><FileText size={23} /><FileImage size={23} /><ScanText size={23} /></div><strong>{file ? file.name : 'Kéo thả tệp vào đây hoặc nhấn để chọn'}</strong><small>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'PDF · DOCX · DOC · PNG · JPG'}</small><span className="button button-outline button-small">Chọn tài liệu</span></div></label><button disabled={!file || busy} className="button button-primary full-button">{busy ? 'Đang tải và trích xuất...' : <><FileUp size={16} /> Tải tài liệu lên</>}</button></form><div className="upload-process"><div><span>01</span><strong>Tải tệp gốc</strong><small>Lưu bản gốc an toàn</small></div><div><span>02</span><strong>Nhận diện văn bản</strong><small>PDF / DOCX / OCR ảnh</small></div><div><span>03</span><strong>Kiểm tra & chuyển đổi</strong><small>Rà soát trước xuất bản</small></div></div></section>
        <section className="panel"><div className="panel-heading"><div><div className="eyebrow">MY DOCUMENTS</div><h3>Tài liệu đã tải lên</h3></div><span className="count-pill">{docs.length}</span></div>{docs.length ? <div className="document-list">{docs.map(doc => <div className={`document-row ${selected?.id === doc.id ? 'selected' : ''}`} key={doc.id}><div className="document-type"><FileText size={20} /></div><div className="document-meta"><strong>{doc.originalName}</strong><small>{(doc.size / 1024 / 1024).toFixed(2)} MB · {new Date(doc.createdAt).toLocaleDateString('vi-VN')}</small></div><span className={`extract-status ${doc.extractionStatus.toLowerCase()}`}>{statusLabel(doc.extractionStatus)}</span><button className="button button-small button-outline" onClick={() => { setSelected(doc); setEditedText(doc.extractedText || ''); }}>Mở</button><button className="icon-button" title="Tải tệp gốc" onClick={() => downloadFile(`/files/${doc.id}/download`, doc.originalName)}><Download size={16} /></button></div>)}</div> : <div className="empty-upload">Bạn chưa tải tài liệu nào lên.</div>}</section>
      </div><aside className="upload-aside"><div className="panel upload-aside-panel"><div className="upload-aside-head"><Sparkles size={18} /><strong>OCR & kiểm tra nội dung</strong></div><p>Với ảnh và tài liệu scan, hệ thống có thể cần OCR. Chất lượng nhận diện phụ thuộc độ rõ của tài liệu.</p><div className="info-callout"><AlertCircle size={16} /> Hệ thống không tự đoán đáp án. Giáo viên cần kiểm tra câu hỏi, lựa chọn và đáp án trước khi xuất bản.</div><div className="upload-tips"><strong>Mẹo để nhận diện tốt hơn</strong><span>• Ảnh thẳng, đủ sáng và rõ chữ.</span><span>• PDF có lớp văn bản sẽ trích xuất nhanh hơn.</span><span>• Bảng, công thức và sơ đồ cần rà soát thủ công.</span></div></div></aside></div>
    {selected && <section className="panel extracted-panel"><div className="panel-heading"><div><div className="eyebrow">TEXT REVIEW</div><h3>{selected.originalName}</h3></div><span className={`extract-status ${selected.extractionStatus.toLowerCase()}`}>{statusLabel(selected.extractionStatus)}</span></div><p className="muted-text">Kiểm tra hoặc chỉnh sửa văn bản đã nhận diện. Nội dung này sẽ được dùng để tạo các câu hỏi ở trạng thái bản nháp.</p><textarea className="extracted-textarea" rows="12" value={editedText} onChange={e => setEditedText(e.target.value)} placeholder="Chưa có văn bản trích xuất. Bạn có thể nhập nội dung tại đây..." /><div className="extracted-actions">{selected.mimeType === 'application/pdf' && <button className="button button-outline" disabled={ocrBusy} onClick={runPdfOcr}><ScanLine size={15} /> {ocrBusy ? ocrProgress : 'Chạy OCR PDF scan'}</button>}<button className="button button-outline" disabled={savingText} onClick={saveText}>{savingText ? 'Đang lưu...' : 'Lưu nội dung chỉnh sửa'}</button><button className="button button-primary" disabled={!editedText.trim() || convertId === selected.id} onClick={() => convert(selected.id)}>{convertId === selected.id ? 'Đang chuyển đổi...' : <><WandSparkles size={16} /> Chuyển thành đề nháp</>}</button></div></section>}
  </>;
}
