import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');
import mammoth from 'mammoth';
import Tesseract from 'tesseract.js';
import PDFDocument from 'pdfkit';
import { Document as DocxDocument, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.PORT || 10000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-this-secret-now';
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(rootDir, 'storage', 'uploads'));
const MAX_UPLOAD_MB = Math.max(1, Number(process.env.MAX_UPLOAD_MB || 20));
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

if (NODE_ENV === 'production' && (!process.env.JWT_SECRET || JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET phải được cấu hình với ít nhất 32 ký tự trong môi trường production.');
}

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(cors({ origin: process.env.APP_URL || true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 350, standardHeaders: 'draft-8', legacyHeaders: false }));

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const cleanUser = ({ id, name, email, role, avatarUrl, createdAt }) => ({ id, name, email, role, avatarUrl, createdAt });
const code = (length = 6) => crypto.randomBytes(8).toString('hex').slice(0, length).toUpperCase();
const normalize = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const sendError = (res, status, message, details) => res.status(status).json({ error: message, ...(details ? { details } : {}) });

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
}
function setAuthCookie(res, token) {
  res.cookie('bc_session', token, {
    httpOnly: true,
    secure: NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}
const optionalAuth = asyncRoute(async (req, _res, next) => {
  const token = req.cookies?.bc_session || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.user = await prisma.user.findUnique({ where: { id: payload.sub } });
    } catch { /* Invalid/expired token is treated as signed out. */ }
  }
  next();
});
const requireAuth = (req, res, next) => req.user ? next() : sendError(res, 401, 'Vui lòng đăng nhập để tiếp tục.');
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return sendError(res, 401, 'Vui lòng đăng nhập.');
  if (!roles.includes(req.user.role)) return sendError(res, 403, 'Bạn không có quyền thực hiện thao tác này.');
  next();
};
const isOwnerOrAdmin = (record, user) => record && (record.creatorId === user.id || user.role === 'ADMIN');

app.use('/api', optionalAuth);
app.get('/api/health', (_req, res) => res.json({ status: 'ok', app: 'Black Clover ExamHub', time: new Date().toISOString() }));

// Authentication
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(100),
  role: z.enum(['STUDENT', 'TEACHER']).default('STUDENT'),
});
app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const input = registerSchema.safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Thông tin đăng ký chưa hợp lệ.', input.error.flatten());
  const email = input.data.email.toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) return sendError(res, 409, 'Email này đã được sử dụng.');
  const passwordHash = await bcrypt.hash(input.data.password, 12);
  const user = await prisma.user.create({ data: { name: input.data.name, email, passwordHash, role: input.data.role } });
  setAuthCookie(res, signToken(user));
  res.status(201).json({ user: cleanUser(user) });
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const input = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Vui lòng nhập email và mật khẩu hợp lệ.');
  const user = await prisma.user.findUnique({ where: { email: input.data.email.toLowerCase() } });
  if (!user || !(await bcrypt.compare(input.data.password, user.passwordHash))) return sendError(res, 401, 'Email hoặc mật khẩu không chính xác.');
  setAuthCookie(res, signToken(user));
  res.json({ user: cleanUser(user) });
}));
app.post('/api/auth/logout', (_req, res) => { res.clearCookie('bc_session', { httpOnly: true, sameSite: 'lax', secure: NODE_ENV === 'production', path: '/' }); res.json({ ok: true }); });
app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: cleanUser(req.user) }));
app.patch('/api/auth/me', requireAuth, asyncRoute(async (req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(80).optional(), avatarUrl: z.string().url().max(500).nullable().optional() }).safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Thông tin hồ sơ chưa hợp lệ.');
  const user = await prisma.user.update({ where: { id: req.user.id }, data: input.data });
  res.json({ user: cleanUser(user) });
}));

// Dashboard summary, scoped to the current role.
app.get('/api/dashboard', requireAuth, asyncRoute(async (req, res) => {
  const user = req.user;
  if (user.role === 'TEACHER' || user.role === 'ADMIN') {
    const examWhere = user.role === 'ADMIN' ? {} : { creatorId: user.id };
    const [examCount, assignmentCount, classrooms, attempts, recentExams] = await Promise.all([
      prisma.exam.count({ where: examWhere }),
      prisma.assignment.count({ where: user.role === 'ADMIN' ? {} : { teacherId: user.id } }),
      prisma.classroom.count({ where: user.role === 'ADMIN' ? {} : { teacherId: user.id } }),
      prisma.attempt.findMany({ where: { exam: { ...examWhere }, status: 'SUBMITTED' }, select: { score: true, maxScore: true, submittedAt: true }, take: 400 }),
      prisma.exam.findMany({ where: examWhere, include: { _count: { select: { questions: true, assignments: true, attempts: true } } }, orderBy: { updatedAt: 'desc' }, take: 6 }),
    ]);
    const graded = attempts.filter(a => a.score !== null);
    const avg = graded.length ? graded.reduce((sum, a) => sum + (a.maxScore ? (a.score / a.maxScore) * 10 : 0), 0) / graded.length : 0;
    const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); return d; });
    const weekly = days.map(d => { const key = d.toISOString().slice(0, 10); const group = graded.filter(a => a.submittedAt && new Date(a.submittedAt).toISOString().slice(0, 10) === key); return { day: d.toLocaleDateString('vi-VN', { weekday: 'short' }).replace('.', ''), score: group.length ? Number((group.reduce((sum, a) => sum + (a.maxScore ? (a.score / a.maxScore) * 10 : 0), 0) / group.length).toFixed(1)) : null, submissions: group.length }; });
    res.json({ role: user.role, weekly, stats: { examCount, assignmentCount, classrooms, submissions: attempts.length, average: Number(avg.toFixed(1)) }, recentExams });
  } else {
    const [attempts, assignments, savedCount, enrolledCount] = await Promise.all([
      prisma.attempt.findMany({ where: { studentId: user.id }, include: { exam: { select: { id: true, title: true, subject: true, grade: true } }, assignment: { select: { title: true, endAt: true, showResult: true } } }, orderBy: { startedAt: 'desc' }, take: 8 }),
      prisma.assignment.findMany({ where: { OR: [{ classroom: { enrollments: { some: { userId: user.id } } } }, { classroomId: null }] }, include: { exam: { select: { title: true, subject: true } } }, orderBy: { createdAt: 'desc' }, take: 8 }),
      prisma.librarySave.count({ where: { userId: user.id } }),
      prisma.classEnrollment.count({ where: { userId: user.id } }),
    ]);
    res.json({ role: user.role, stats: { attempts: attempts.length, savedCount, enrolledCount, completed: attempts.filter(a => a.status === 'SUBMITTED').length }, attempts, assignments });
  }
}));

// Exams and question builder
const questionSchema = z.object({
  id: z.string().optional(),
  type: z.enum(['SINGLE', 'MULTIPLE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'MATCHING']),
  prompt: z.string().trim().min(1).max(12000),
  options: z.any().optional().nullable(),
  correctAnswer: z.any().optional().nullable(),
  explanation: z.string().max(5000).optional().nullable(),
  points: z.number().min(0).max(100).default(1),
  imageUrl: z.string().max(500).optional().nullable().refine(value => !value || /^https?:\/\//i.test(value) || /^\/api\/question-images\/[A-Za-z0-9_-]+$/.test(value), 'Hình ảnh cần là URL http(s) hoặc ảnh đã tải lên trong Black Clover'),
});
const examSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().max(5000).optional().nullable(),
  subject: z.string().trim().min(1).max(80),
  grade: z.number().int().min(1).max(12).optional().nullable(),
  topic: z.string().max(120).optional().nullable(),
  semester: z.enum(['HK1', 'HK2', 'ALL']).optional().nullable(),
  examType: z.enum(['ON_TAP', 'TRAC_NGHIEM', 'TU_LUAN', 'KET_HOP', 'MINH_HOA']).default('ON_TAP'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  durationMin: z.number().int().min(1).max(300).default(45),
  visibility: z.enum(['PRIVATE', 'PUBLIC']).default('PRIVATE'),
  status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
  questions: z.array(questionSchema).max(300).optional(),
});
const questionInclude = { orderBy: { order: 'asc' } };
app.get('/api/exams', requireAuth, asyncRoute(async (req, res) => {
  const exams = await prisma.exam.findMany({ where: req.user.role === 'ADMIN' ? {} : { creatorId: req.user.id }, include: { _count: { select: { questions: true, assignments: true, attempts: true } } }, orderBy: { updatedAt: 'desc' } });
  res.json({ exams });
}));
app.post('/api/exams', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Dữ liệu đề thi chưa hợp lệ.', parsed.error.flatten());
  const { questions = [], ...data } = parsed.data;
  const status = data.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
  const exam = await prisma.exam.create({ data: {
    ...data, creatorId: req.user.id, status,
    publishedAt: status === 'PUBLISHED' ? new Date() : null,
    questions: { create: questions.map((q, index) => ({ ...q, order: index })) },
  }, include: { questions: questionInclude } });
  res.status(201).json({ exam });
}));
app.get('/api/exams/:id', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, include: { questions: questionInclude, documents: { select: { id: true, originalName: true, mimeType: true, size: true, createdAt: true } }, creator: { select: { id: true, name: true } }, _count: { select: { attempts: true, assignments: true } } } });
  if (!exam) return sendError(res, 404, 'Không tìm thấy đề thi.');
  const canManage = isOwnerOrAdmin(exam, req.user);
  if (!canManage && !(exam.status === 'PUBLISHED' && exam.visibility === 'PUBLIC')) return sendError(res, 403, 'Đề thi này chưa được chia sẻ công khai.');
  if (!canManage) await prisma.exam.update({ where: { id: exam.id }, data: { viewCount: { increment: 1 } } });
  res.json({ exam: { ...exam, questions: exam.questions.map(q => canManage ? q : ({ ...q, correctAnswer: undefined, explanation: undefined })) } });
}));
app.post('/api/exams/:id/start', requireRole('STUDENT', 'TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, include: { questions: questionInclude } });
  if (!exam || exam.status !== 'PUBLISHED' || exam.visibility !== 'PUBLIC') return sendError(res, 404, 'Không tìm thấy đề thi công khai.');
  let attempt = await prisma.attempt.findFirst({ where: { assignmentId: null, examId: exam.id, studentId: req.user.id, status: 'IN_PROGRESS' }, orderBy: { startedAt: 'desc' } });
  const now = new Date();
  if (attempt && attempt.deadlineAt && now >= attempt.deadlineAt) { await submitAttempt(attempt.id, req.user.id, true); attempt = null; }
  if (!attempt) attempt = await prisma.attempt.create({ data: { examId: exam.id, studentId: req.user.id, deadlineAt: new Date(now.getTime() + exam.durationMin * 60_000), maxScore: exam.questions.reduce((s, q) => s + q.points, 0) } });
  res.json({ attempt: { id: attempt.id, startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt, answers: attempt.answers }, exam: { id: exam.id, title: exam.title, durationMin: exam.durationMin, questions: exam.questions.map(q => ({ id: q.id, order: q.order, type: q.type, prompt: q.prompt, options: q.options, points: q.points, imageUrl: q.imageUrl })) } });
}));
app.put('/api/exams/:id', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const existing = await prisma.exam.findUnique({ where: { id: req.params.id } });
  if (!existing) return sendError(res, 404, 'Không tìm thấy đề thi.');
  if (!isOwnerOrAdmin(existing, req.user)) return sendError(res, 403, 'Bạn không sở hữu đề thi này.');
  if (await prisma.attempt.count({ where: { examId: existing.id } })) return sendError(res, 409, 'Đề thi đã có lượt làm bài. Để bảo toàn lịch sử và đáp án, hãy tạo bản sao mới thay vì thay đổi cấu trúc câu hỏi.');
  const parsed = examSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Dữ liệu đề thi chưa hợp lệ.', parsed.error.flatten());
  const { questions = [], ...data } = parsed.data;
  const status = data.status || existing.status;
  const exam = await prisma.$transaction(async tx => {
    await tx.question.deleteMany({ where: { examId: existing.id } });
    return tx.exam.update({ where: { id: existing.id }, data: {
      ...data, status, publishedAt: status === 'PUBLISHED' ? (existing.publishedAt || new Date()) : null,
      questions: { create: questions.map((q, index) => ({ ...q, order: index })) },
    }, include: { questions: questionInclude } });
  });
  res.json({ exam });
}));
app.delete('/api/exams/:id', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
  if (!exam) return sendError(res, 404, 'Không tìm thấy đề thi.');
  if (!isOwnerOrAdmin(exam, req.user)) return sendError(res, 403, 'Bạn không có quyền xóa đề thi này.');
  const attempts = await prisma.attempt.count({ where: { examId: exam.id } });
  if (attempts) { const archived = await prisma.exam.update({ where: { id: exam.id }, data: { status: 'ARCHIVED', visibility: 'PRIVATE' } }); return res.json({ ok: true, archived: true, exam: archived }); }
  await prisma.exam.delete({ where: { id: exam.id } });
  res.json({ ok: true, archived: false });
}));

// Assignments
app.post('/api/assignments', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const input = z.object({ examId: z.string(), title: z.string().min(2).max(160).optional(), classroomId: z.string().nullable().optional(), startAt: z.string().datetime().nullable().optional(), endAt: z.string().datetime().nullable().optional(), durationMin: z.number().int().min(1).max(300).optional(), showResult: z.boolean().default(true), shuffleQuestions: z.boolean().default(false), shuffleOptions: z.boolean().default(false) }).safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Thiết lập bài giao chưa hợp lệ.', input.error.flatten());
  if (input.data.startAt && input.data.endAt && new Date(input.data.endAt) <= new Date(input.data.startAt)) return sendError(res, 400, 'Thời điểm kết thúc phải sau thời điểm bắt đầu.');
  const exam = await prisma.exam.findUnique({ where: { id: input.data.examId } });
  if (!exam || !isOwnerOrAdmin(exam, req.user)) return sendError(res, 404, 'Không tìm thấy đề thi của bạn.');
  if (exam.status !== 'PUBLISHED') return sendError(res, 400, 'Hãy xuất bản đề thi trước khi giao bài.');
  if (input.data.classroomId) {
    const classroom = await prisma.classroom.findUnique({ where: { id: input.data.classroomId } });
    if (!classroom || (classroom.teacherId !== req.user.id && req.user.role !== 'ADMIN')) return sendError(res, 403, 'Lớp học không thuộc quyền quản lý của bạn.');
  }
  const assignment = await prisma.assignment.create({ data: {
    examId: exam.id, teacherId: req.user.id, title: input.data.title || exam.title,
    classroomId: input.data.classroomId || null,
    startAt: input.data.startAt ? new Date(input.data.startAt) : null,
    endAt: input.data.endAt ? new Date(input.data.endAt) : null,
    durationMin: input.data.durationMin || exam.durationMin,
    showResult: input.data.showResult, shuffleQuestions: input.data.shuffleQuestions,
    shuffleOptions: input.data.shuffleOptions, accessCode: code(7),
  }, include: { exam: { select: { id: true, title: true, subject: true } }, classroom: { select: { name: true } } } });
  res.status(201).json({ assignment, shareUrl: `${process.env.APP_URL || ''}/take/${assignment.accessCode}` });
}));
app.get('/api/assignments', requireAuth, asyncRoute(async (req, res) => {
  const where = req.user.role === 'ADMIN' ? {} : { teacherId: req.user.id };
  const assignments = await prisma.assignment.findMany({ where, include: { exam: { select: { title: true, subject: true } }, classroom: { select: { name: true } }, _count: { select: { attempts: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ assignments });
}));
app.get('/api/assignments/code/:code', requireAuth, asyncRoute(async (req, res) => {
  const assignment = await prisma.assignment.findUnique({ where: { accessCode: req.params.code.toUpperCase() }, include: { exam: { select: { id: true, title: true, description: true, subject: true, grade: true, durationMin: true, _count: { select: { questions: true } } } }, classroom: { select: { name: true, teacher: { select: { name: true } } } } } });
  if (!assignment) return sendError(res, 404, 'Mã tham gia không tồn tại.');
  res.json({ assignment: { ...assignment, exam: assignment.exam } });
}));

function shuffled(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
app.post('/api/assignments/:code/start', requireRole('STUDENT', 'TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const assignment = await prisma.assignment.findUnique({ where: { accessCode: req.params.code.toUpperCase() }, include: { exam: { include: { questions: questionInclude } }, classroom: true } });
  if (!assignment || assignment.exam.status !== 'PUBLISHED') return sendError(res, 404, 'Mã bài kiểm tra không tồn tại hoặc đã bị đóng.');
  const now = new Date();
  if (assignment.startAt && now < assignment.startAt) return sendError(res, 409, 'Bài kiểm tra chưa đến thời gian bắt đầu.');
  if (assignment.endAt && now > assignment.endAt) return sendError(res, 409, 'Bài kiểm tra đã đóng.');
  if (assignment.classroomId) {
    const enrolled = await prisma.classEnrollment.findUnique({ where: { classroomId_userId: { classroomId: assignment.classroomId, userId: req.user.id } } });
    if (!enrolled && assignment.teacherId !== req.user.id && req.user.role !== 'ADMIN') return sendError(res, 403, 'Bạn cần tham gia lớp học trước khi làm bài.');
  }
  let attempt = await prisma.attempt.findFirst({ where: { assignmentId: assignment.id, studentId: req.user.id, status: 'IN_PROGRESS' }, orderBy: { startedAt: 'desc' } });
  if (attempt && attempt.deadlineAt && now >= attempt.deadlineAt) {
    await submitAttempt(attempt.id, req.user.id, true);
    attempt = null;
  }
  if (!attempt) {
    const duration = assignment.durationMin || assignment.exam.durationMin;
    const questionOrder = (assignment.shuffleQuestions ? shuffled(assignment.exam.questions) : assignment.exam.questions).map(q => q.id);
    const optionOrder = {};
    if (assignment.shuffleOptions) {
      for (const question of assignment.exam.questions) {
        if (Array.isArray(question.options)) optionOrder[question.id] = shuffled(question.options).map(option => option.id);
      }
    }
    attempt = await prisma.attempt.create({ data: {
      assignmentId: assignment.id, examId: assignment.examId, studentId: req.user.id,
      deadlineAt: new Date(now.getTime() + duration * 60_000),
      maxScore: assignment.exam.questions.reduce((s, q) => s + q.points, 0),
      questionOrder, optionOrder,
    } });
  }
  // Persisted ordering guarantees refreshes do not reshuffle a student's active attempt.
  let questionOrder = Array.isArray(attempt.questionOrder) ? attempt.questionOrder : null;
  let optionOrder = attempt.optionOrder && typeof attempt.optionOrder === 'object' ? attempt.optionOrder : {};
  if (!questionOrder) {
    questionOrder = (assignment.shuffleQuestions ? shuffled(assignment.exam.questions) : assignment.exam.questions).map(q => q.id);
    if (assignment.shuffleOptions) {
      for (const question of assignment.exam.questions) {
        if (Array.isArray(question.options)) optionOrder[question.id] = shuffled(question.options).map(option => option.id);
      }
    }
    attempt = await prisma.attempt.update({ where: { id: attempt.id }, data: { questionOrder, optionOrder } });
  }
  const questionById = new Map(assignment.exam.questions.map(q => [q.id, q]));
  const orderedQuestions = questionOrder.map(id => questionById.get(id)).filter(Boolean);
  const visibleQuestions = orderedQuestions.map(q => {
    let options = q.options;
    const order = optionOrder[q.id];
    if (Array.isArray(options) && Array.isArray(order)) {
      const optionById = new Map(options.map(option => [option.id, option]));
      options = order.map(id => optionById.get(id)).filter(Boolean);
    }
    return { id: q.id, order: q.order, type: q.type, prompt: q.prompt, options, points: q.points, imageUrl: q.imageUrl };
  });
  res.json({ attempt: { id: attempt.id, startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt, answers: attempt.answers }, exam: { id: assignment.exam.id, title: assignment.exam.title, durationMin: assignment.durationMin, questions: visibleQuestions } });
}));

function answerIsCorrect(question, answer) {
  const key = question.correctAnswer;
  if (key === null || key === undefined) return false;
  if (question.type === 'SINGLE' || question.type === 'TRUE_FALSE') return normalize(answer) === normalize(key);
  if (question.type === 'MULTIPLE') {
    if (!Array.isArray(answer) || !Array.isArray(key)) return false;
    return [...answer].map(normalize).sort().join('|') === [...key].map(normalize).sort().join('|');
  }
  if (question.type === 'FILL_BLANK' || question.type === 'SHORT_ANSWER') {
    const keys = Array.isArray(key) ? key : [key];
    return keys.some(k => normalize(k) === normalize(answer));
  }
  if (question.type === 'MATCHING') return JSON.stringify(sortObject(answer)) === JSON.stringify(sortObject(key));
  return false;
}
function sortObject(v) { if (Array.isArray(v)) return v.map(sortObject); if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortObject(v[k])])); return normalize(v); }
async function submitAttempt(attemptId, userId, auto = false) {
  const attempt = await prisma.attempt.findUnique({ where: { id: attemptId }, include: { exam: { include: { questions: true } } } });
  if (!attempt || attempt.studentId !== userId || attempt.status === 'SUBMITTED') return attempt;
  const answerMap = attempt.answers || {};
  let score = 0; let pendingEssay = false;
  for (const q of attempt.exam.questions) {
    if (q.type === 'ESSAY') { pendingEssay = true; continue; }
    if (answerIsCorrect(q, answerMap[q.id])) score += q.points;
  }
  const updated = await prisma.attempt.update({ where: { id: attemptId }, data: {
    status: 'SUBMITTED', submittedAt: new Date(), score,
    gradingStatus: pendingEssay ? 'PENDING_REVIEW' : 'AUTO_GRADED',
  } });
  return updated;
}
app.patch('/api/attempts/:id/answers', requireAuth, asyncRoute(async (req, res) => {
  const input = z.object({ answers: z.record(z.string(), z.any()) }).safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Dữ liệu câu trả lời không hợp lệ.');
  const attempt = await prisma.attempt.findUnique({ where: { id: req.params.id } });
  if (!attempt || attempt.studentId !== req.user.id) return sendError(res, 404, 'Không tìm thấy lượt làm bài.');
  if (attempt.status !== 'IN_PROGRESS') return sendError(res, 409, 'Bài làm đã được nộp.');
  if (attempt.deadlineAt && new Date() >= attempt.deadlineAt) {
    await submitAttempt(attempt.id, req.user.id, true);
    return sendError(res, 409, 'Đã hết giờ; hệ thống đã tự động nộp bài.');
  }
  const examQuestions = await prisma.question.findMany({ where: { examId: attempt.examId }, select: { id: true } });
  const allowed = new Set(examQuestions.map(q => q.id));
  const answers = Object.fromEntries(Object.entries({ ...(attempt.answers || {}), ...input.data.answers }).filter(([id]) => allowed.has(id)));
  await prisma.attempt.update({ where: { id: attempt.id }, data: { answers } });
  res.json({ saved: true, savedAt: new Date().toISOString() });
}));
app.post('/api/attempts/:id/submit', requireAuth, asyncRoute(async (req, res) => {
  const attempt = await prisma.attempt.findUnique({ where: { id: req.params.id } });
  if (!attempt || (attempt.studentId !== req.user.id && req.user.role !== 'ADMIN')) return sendError(res, 404, 'Không tìm thấy lượt làm bài.');
  const updated = await submitAttempt(attempt.id, attempt.studentId);
  res.json({ attempt: { id: updated.id, status: updated.status, score: updated.score, maxScore: updated.maxScore, gradingStatus: updated.gradingStatus } });
}));
app.get('/api/attempts', requireAuth, asyncRoute(async (req, res) => {
  const where = req.user.role === 'STUDENT' ? { studentId: req.user.id } : req.user.role === 'ADMIN' ? {} : { exam: { creatorId: req.user.id } };
  const attempts = await prisma.attempt.findMany({ where, include: { student: { select: { id: true, name: true, email: true } }, exam: { select: { id: true, title: true, subject: true } }, assignment: { select: { title: true, showResult: true } } }, orderBy: { startedAt: 'desc' }, take: 100 });
  res.json({ attempts });
}));
app.get('/api/attempts/:id', requireAuth, asyncRoute(async (req, res) => {
  const attempt = await prisma.attempt.findUnique({ where: { id: req.params.id }, include: { exam: { include: { questions: questionInclude, creator: { select: { id: true } } } }, student: { select: { id: true, name: true } }, assignment: true } });
  if (!attempt) return sendError(res, 404, 'Không tìm thấy kết quả.');
  const isTeacher = attempt.exam.creator.id === req.user.id || req.user.role === 'ADMIN';
  const isStudent = attempt.studentId === req.user.id;
  if (!isTeacher && !isStudent) return sendError(res, 403, 'Bạn không có quyền xem kết quả này.');
  if (isStudent && attempt.assignment && !attempt.assignment.showResult && attempt.status === 'SUBMITTED') return res.json({ attempt: { id: attempt.id, status: attempt.status, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, gradingStatus: attempt.gradingStatus, exam: { title: attempt.exam.title }, resultHidden: true } });
  const answersVisible = attempt.status === 'SUBMITTED';
  const questionById = new Map(attempt.exam.questions.map(q => [q.id, q]));
  const savedOrder = Array.isArray(attempt.questionOrder) ? attempt.questionOrder : attempt.exam.questions.map(q => q.id);
  const savedOptions = attempt.optionOrder && typeof attempt.optionOrder === 'object' ? attempt.optionOrder : {};
  const orderedQuestions = savedOrder.map(id => questionById.get(id)).filter(Boolean).map(q => {
    let options = q.options;
    const optionIds = savedOptions[q.id];
    if (Array.isArray(options) && Array.isArray(optionIds)) {
      const optionById = new Map(options.map(option => [option.id, option]));
      options = optionIds.map(id => optionById.get(id)).filter(Boolean);
    }
    return { ...q, options, correctAnswer: answersVisible || isTeacher ? q.correctAnswer : undefined, explanation: answersVisible || isTeacher ? q.explanation : undefined };
  });
  res.json({ attempt: { ...attempt, exam: { ...attempt.exam, questions: orderedQuestions } } });
}));
app.patch('/api/attempts/:id/grade', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const attempt = await prisma.attempt.findUnique({ where: { id: req.params.id }, include: { exam: { include: { questions: true } } } });
  if (!attempt || (attempt.exam.creatorId !== req.user.id && req.user.role !== 'ADMIN')) return sendError(res, 404, 'Không tìm thấy bài làm thuộc đề thi của bạn.');
  if (attempt.status !== 'SUBMITTED') return sendError(res, 409, 'Chỉ có thể chấm bài đã nộp.');
  const input = z.object({ grades: z.record(z.string(), z.number().min(0)) }).safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Điểm chấm không hợp lệ.');
  const answers = attempt.answers || {}; let autoScore = 0; let manualScore = 0; const grades = {};
  for (const q of attempt.exam.questions) {
    if (q.type === 'ESSAY') {
      const score = input.data.grades[q.id] ?? 0;
      if (score > q.points) return sendError(res, 400, `Điểm câu ${q.order + 1} vượt quá ${q.points}.`);
      grades[q.id] = score; manualScore += score;
    } else if (answerIsCorrect(q, answers[q.id])) autoScore += q.points;
  }
  const hasEssay = attempt.exam.questions.some(q => q.type === 'ESSAY');
  const updated = await prisma.attempt.update({ where: { id: attempt.id }, data: {
    manualGrades: grades, score: autoScore + manualScore,
    gradingStatus: hasEssay ? 'GRADED' : 'AUTO_GRADED', gradedById: req.user.id, gradedAt: new Date(),
  } });
  res.json({ attempt: updated });
}));

// Classroom management
app.post('/api/classes', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const input = z.object({ name: z.string().min(2).max(100), subject: z.string().max(80).optional(), grade: z.number().int().min(1).max(12).nullable().optional(), description: z.string().max(1000).optional() }).safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Thông tin lớp học chưa hợp lệ.');
  const classroom = await prisma.classroom.create({ data: { ...input.data, teacherId: req.user.id, joinCode: code(6) } });
  res.status(201).json({ classroom });
}));
app.get('/api/classes', requireAuth, asyncRoute(async (req, res) => {
  const where = req.user.role === 'STUDENT' ? { enrollments: { some: { userId: req.user.id } } } : req.user.role === 'ADMIN' ? {} : { teacherId: req.user.id };
  const classrooms = await prisma.classroom.findMany({ where, include: { teacher: { select: { name: true } }, _count: { select: { enrollments: true, assignments: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ classrooms });
}));
app.post('/api/classes/join', requireRole('STUDENT'), asyncRoute(async (req, res) => {
  const joinCode = String(req.body.joinCode || '').toUpperCase().trim();
  const classroom = await prisma.classroom.findUnique({ where: { joinCode } });
  if (!classroom) return sendError(res, 404, 'Mã lớp không tồn tại.');
  await prisma.classEnrollment.upsert({ where: { classroomId_userId: { classroomId: classroom.id, userId: req.user.id } }, update: {}, create: { classroomId: classroom.id, userId: req.user.id } });
  res.json({ ok: true, classroom: { id: classroom.id, name: classroom.name } });
}));
app.get('/api/classes/:id/members', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const classroom = await prisma.classroom.findUnique({ where: { id: req.params.id }, include: { enrollments: { include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { joinedAt: 'asc' } } } });
  if (!classroom || (classroom.teacherId !== req.user.id && req.user.role !== 'ADMIN')) return sendError(res, 404, 'Không tìm thấy lớp học.');
  res.json({ classroom: { id: classroom.id, name: classroom.name, members: classroom.enrollments.map(e => ({ ...e.user, joinedAt: e.joinedAt })) } });
}));

// Public exam library, saves, ratings, discussion and reports
app.get('/api/library', asyncRoute(async (req, res) => {
  const { q, subject, grade, semester, examType, difficulty, sort = 'newest', page = '1' } = req.query;
  const where = { status: 'PUBLISHED', visibility: 'PUBLIC', ...(subject ? { subject: String(subject) } : {}), ...(grade ? { grade: Number(grade) } : {}), ...(semester ? { semester: String(semester) } : {}), ...(examType ? { examType: String(examType) } : {}), ...(difficulty ? { difficulty: String(difficulty) } : {}), ...(q ? { OR: [{ title: { contains: String(q), mode: 'insensitive' } }, { description: { contains: String(q), mode: 'insensitive' } }, { topic: { contains: String(q), mode: 'insensitive' } }] } : {}) };
  const take = 18; const skip = (Math.max(1, Number(page) || 1) - 1) * take;
  const orderBy = sort === 'popular' ? { savedBy: { _count: 'desc' } } : sort === 'rating' ? { ratings: { _count: 'desc' } } : { publishedAt: 'desc' };
  const [exams, total] = await Promise.all([
    prisma.exam.findMany({ where, include: { creator: { select: { id: true, name: true } }, _count: { select: { questions: true, savedBy: true, ratings: true, comments: true } }, ratings: { select: { score: true } } }, orderBy, skip, take }),
    prisma.exam.count({ where }),
  ]);
  res.json({ exams: exams.map(e => ({ ...e, avgRating: e.ratings.length ? Number((e.ratings.reduce((s, x) => s + x.score, 0) / e.ratings.length).toFixed(1)) : null, ratings: undefined })), total, page: Math.max(1, Number(page) || 1), pages: Math.ceil(total / take) });
}));
app.post('/api/library/:id/save', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id } });
  if (!exam || exam.status !== 'PUBLISHED' || exam.visibility !== 'PUBLIC') return sendError(res, 404, 'Không tìm thấy đề thi công khai.');
  const key = { userId_examId: { userId: req.user.id, examId: exam.id } };
  const exists = await prisma.librarySave.findUnique({ where: key });
  if (exists) await prisma.librarySave.delete({ where: key }); else await prisma.librarySave.create({ data: { userId: req.user.id, examId: exam.id } });
  res.json({ saved: !exists });
}));
app.get('/api/library/saved', requireAuth, asyncRoute(async (req, res) => {
  const saves = await prisma.librarySave.findMany({ where: { userId: req.user.id }, include: { exam: { include: { creator: { select: { name: true } }, _count: { select: { questions: true, savedBy: true } } } } }, orderBy: { createdAt: 'desc' } });
  res.json({ exams: saves.map(s => s.exam) });
}));
app.post('/api/library/:id/rating', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, select: { status: true, visibility: true } });
  if (!exam || exam.status !== 'PUBLISHED' || exam.visibility !== 'PUBLIC') return sendError(res, 404, 'Không tìm thấy đề thi công khai.');
  const score = z.number().int().min(1).max(5).safeParse(req.body.score);
  if (!score.success) return sendError(res, 400, 'Đánh giá phải từ 1 đến 5 sao.');
  const rating = await prisma.rating.upsert({ where: { userId_examId: { userId: req.user.id, examId: req.params.id } }, update: { score: score.data }, create: { userId: req.user.id, examId: req.params.id, score: score.data } });
  res.json({ rating });
}));
app.get('/api/library/:id/comments', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, select: { creatorId: true, status: true, visibility: true } });
  const canView = exam && ((exam.status === 'PUBLISHED' && exam.visibility === 'PUBLIC') || exam.creatorId === req.user.id || req.user.role === 'ADMIN');
  if (!canView) return sendError(res, 404, 'Không tìm thấy cuộc thảo luận.');
  const comments = await prisma.comment.findMany({ where: { examId: req.params.id }, include: { user: { select: { name: true, role: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  res.json({ comments });
}));
app.post('/api/library/:id/comments', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, select: { status: true, visibility: true } });
  if (!exam || exam.status !== 'PUBLISHED' || exam.visibility !== 'PUBLIC') return sendError(res, 404, 'Không tìm thấy đề thi công khai.');
  const content = z.string().trim().min(2).max(1500).safeParse(req.body.content);
  if (!content.success) return sendError(res, 400, 'Bình luận cần từ 2 đến 1.500 ký tự.');
  const comment = await prisma.comment.create({ data: { userId: req.user.id, examId: req.params.id, content: content.data }, include: { user: { select: { name: true, role: true } } } });
  res.status(201).json({ comment });
}));
app.post('/api/library/:id/report', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, select: { status: true, visibility: true } });
  if (!exam || exam.status !== 'PUBLISHED' || exam.visibility !== 'PUBLIC') return sendError(res, 404, 'Không tìm thấy đề thi công khai.');
  const reason = z.string().trim().min(5).max(1200).safeParse(req.body.reason);
  if (!reason.success) return sendError(res, 400, 'Vui lòng mô tả lý do báo cáo.');
  const report = await prisma.report.create({ data: { authorId: req.user.id, examId: req.params.id, reason: reason.data } });
  res.status(201).json({ report });
}));

// Uploads: PDF/DOCX/images. All originals remain private unless attached to a public exam.
const allowedExt = new Set(['.pdf', '.docx', '.doc', '.png', '.jpg', '.jpeg']);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
});
const upload = multer({ storage, limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 }, fileFilter: (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimeOkay = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword', 'image/png', 'image/jpeg'].includes(file.mimetype);
  cb(null, allowedExt.has(ext) && mimeOkay);
} });
app.post('/api/uploads', requireRole('TEACHER', 'ADMIN'), (req, res, next) => upload.single('file')(req, res, err => {
  if (err) return sendError(res, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, err.code === 'LIMIT_FILE_SIZE' ? `File vượt quá ${MAX_UPLOAD_MB} MB.` : 'Không thể tải tệp này lên. Hãy kiểm tra định dạng và dung lượng.');
  next();
}), asyncRoute(async (req, res) => {
  if (!req.file) return sendError(res, 400, 'Vui lòng chọn PDF, DOC/DOCX hoặc ảnh PNG/JPG.');
  const ext = path.extname(req.file.originalname).toLowerCase();
  let extractedText = ''; let extractionStatus = 'PENDING';
  try {
    if (ext === '.pdf') {
      const buffer = fs.readFileSync(req.file.path);
      const parsed = await pdfParse(buffer);
      extractedText = (parsed.text || '').trim();
      extractionStatus = extractedText.length > 40 ? 'EXTRACTED' : 'NEEDS_OCR';
    } else if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: req.file.path });
      extractedText = (result.value || '').trim(); extractionStatus = extractedText ? 'EXTRACTED' : 'NEEDS_OCR';
    } else if (ext === '.doc') {
      extractionStatus = 'NEEDS_OCR';
      extractedText = ''; 
    } else if (['.png', '.jpg', '.jpeg'].includes(ext)) {
      if (process.env.OCR_ENABLED !== 'false') {
        const { data } = await Tesseract.recognize(req.file.path, 'vie+eng');
        extractedText = (data.text || '').trim(); extractionStatus = extractedText ? 'EXTRACTED' : 'NEEDS_OCR';
      } else extractionStatus = 'NEEDS_OCR';
    }
  } catch (error) {
    console.error('Document extraction failed:', error.message);
    extractionStatus = 'FAILED';
  }
  const document = await prisma.document.create({ data: {
    ownerId: req.user.id, originalName: path.basename(req.file.originalname), storedName: req.file.filename,
    mimeType: req.file.mimetype, size: req.file.size, extractedText, extractionStatus,
  } });
  res.status(201).json({ document: { ...document, downloadUrl: `/api/files/${document.id}/download` } });
}));
app.patch('/api/uploads/:id/text', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const document = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!document || (document.ownerId !== req.user.id && req.user.role !== 'ADMIN')) return sendError(res, 404, 'Không tìm thấy tài liệu của bạn.');
  const extractedText = z.string().max(500000).safeParse(req.body.extractedText);
  if (!extractedText.success) return sendError(res, 400, 'Nội dung vượt quá giới hạn cho phép.');
  const updated = await prisma.document.update({ where: { id: document.id }, data: { extractedText: extractedText.data, extractionStatus: extractedText.data.trim() ? 'EXTRACTED' : 'NEEDS_OCR' } });
  res.json({ document: updated });
}));
app.get('/api/uploads', requireAuth, asyncRoute(async (req, res) => {
  const documents = await prisma.document.findMany({ where: req.user.role === 'ADMIN' ? {} : { ownerId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 100 });
  res.json({ documents: documents.map(d => ({ ...d, downloadUrl: `/api/files/${d.id}/download` })) });
}));
app.post('/api/uploads/:id/convert', requireRole('TEACHER', 'ADMIN'), asyncRoute(async (req, res) => {
  const document = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!document || (document.ownerId !== req.user.id && req.user.role !== 'ADMIN')) return sendError(res, 404, 'Không tìm thấy tài liệu của bạn.');
  const text = (document.extractedText || '').replace(/\r/g, '');
  if (!text.trim()) return sendError(res, 422, 'Tài liệu chưa có văn bản trích xuất. Với PDF scan, cần OCR hoặc nhập nội dung thủ công.');
  // Heuristic question segmentation. This is intentionally a draft-only conversion: answers are never inferred.
  const blocks = text.split(/(?=^\s*(?:Câu|Question)\s*\d+\s*[.:)]?)/gim).map(s => s.trim()).filter(Boolean);
  const questions = blocks.filter(s => /^(Câu|Question)\s*\d+/i.test(s)).slice(0, 150).map(block => {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const optionPattern = /^([A-D])\s*[.)-]\s*/i;
    const options = lines.filter(l => optionPattern.test(l)).map(l => ({ id: l.match(optionPattern)[1].toUpperCase(), text: l.replace(optionPattern, '').trim() }));
    const prompt = lines.filter(l => !optionPattern.test(l)).join(' ').replace(/^(Câu|Question)\s*\d+\s*[.:)]?\s*/i, '').slice(0, 5000);
    return { type: options.length >= 2 ? 'SINGLE' : 'SHORT_ANSWER', prompt: prompt || lines[0].slice(0, 5000), options: options.length ? options : null, correctAnswer: null, explanation: 'Được trích xuất tự động; giáo viên cần kiểm tra và nhập đáp án.', points: 1 };
  });
  const fallback = questions.length ? questions : [{ type: 'ESSAY', prompt: text.slice(0, 10000), options: null, correctAnswer: null, explanation: 'Nội dung trích xuất từ tài liệu. Hãy chia thành các câu hỏi và rà soát trước khi xuất bản.', points: 10 }];
  const exam = await prisma.exam.create({ data: {
    creatorId: req.user.id, title: path.parse(document.originalName).name.slice(0, 170), subject: 'Chưa phân loại', status: 'DRAFT', visibility: 'PRIVATE',
    description: `Đề nháp được tạo từ tệp ${document.originalName}. Vui lòng rà soát nội dung và đáp án.`,
    questions: { create: fallback.map((q, i) => ({ ...q, order: i })) },
    documents: { connect: { id: document.id } },
  }, include: { questions: questionInclude } });
  res.status(201).json({ exam, warning: 'Hệ thống không suy đoán đáp án. Hãy kiểm tra từng câu hỏi, lựa chọn và đáp án trước khi xuất bản.' });
}));
app.get('/api/question-images/:id', requireAuth, asyncRoute(async (req, res) => {
  const doc = await prisma.document.findUnique({ where: { id: req.params.id } });
  if (!doc || !['image/png', 'image/jpeg'].includes(doc.mimeType)) return sendError(res, 404, 'Không tìm thấy ảnh câu hỏi.');
  const imagePath = `/api/question-images/${doc.id}`;
  const reference = await prisma.question.findFirst({ where: { imageUrl: imagePath }, include: { exam: { select: { creatorId: true, status: true, visibility: true } } } });
  const isPublicExamImage = Boolean(reference?.exam && reference.exam.status === 'PUBLISHED' && reference.exam.visibility === 'PUBLIC');
  const allowed = doc.ownerId === req.user.id || req.user.role === 'ADMIN' || isPublicExamImage;
  if (!allowed) return sendError(res, 403, 'Ảnh này chưa được chia sẻ.');
  const full = path.join(UPLOAD_DIR, path.basename(doc.storedName));
  if (!fs.existsSync(full)) return sendError(res, 410, 'Ảnh không còn trong vùng lưu trữ.');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', isPublicExamImage ? 'public, max-age=3600' : 'private, no-store');
  res.type(doc.mimeType).sendFile(full);
}));

app.get('/api/files/:id/download', requireAuth, asyncRoute(async (req, res) => {
  const doc = await prisma.document.findUnique({ where: { id: req.params.id }, include: { exam: true } });
  if (!doc) return sendError(res, 404, 'Không tìm thấy tệp.');
  const allowed = doc.ownerId === req.user.id || req.user.role === 'ADMIN' || (doc.exam && doc.exam.status === 'PUBLISHED' && doc.exam.visibility === 'PUBLIC');
  if (!allowed) return sendError(res, 403, 'Tệp này không được chia sẻ với bạn.');
  if (doc.exam && doc.exam.status === 'PUBLISHED' && doc.exam.visibility === 'PUBLIC' && doc.exam.creatorId !== req.user.id) await prisma.exam.update({ where: { id: doc.exam.id }, data: { downloadCount: { increment: 1 } } });
  const full = path.join(UPLOAD_DIR, path.basename(doc.storedName));
  if (!fs.existsSync(full)) return sendError(res, 410, 'Tệp không còn trong vùng lưu trữ.');
  res.download(full, doc.originalName);
}));

// Export exam to PDF or DOCX. Answer keys are only available to the owner/admin.
app.get('/api/exams/:id/export/:format', requireAuth, asyncRoute(async (req, res) => {
  const exam = await prisma.exam.findUnique({ where: { id: req.params.id }, include: { questions: questionInclude, creator: { select: { id: true } } } });
  if (!exam) return sendError(res, 404, 'Không tìm thấy đề thi.');
  const isTeacher = exam.creatorId === req.user.id || req.user.role === 'ADMIN';
  if (!isTeacher && !(exam.status === 'PUBLISHED' && exam.visibility === 'PUBLIC')) return sendError(res, 403, 'Bạn không có quyền tải đề thi này.');
  const includeAnswers = isTeacher && req.query.answers === 'true';
  const keyOnly = includeAnswers && req.query.keyOnly === 'true';
  const format = String(req.params.format).toLowerCase();
  if (!isTeacher) await prisma.exam.update({ where: { id: exam.id }, data: { downloadCount: { increment: 1 } } });
  const safeName = exam.title.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 70) || 'de-thi';
  if (format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}.pdf`);
    const pdf = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true }); pdf.pipe(res);
    const fontCandidates = [process.env.PDF_FONT_PATH, '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf'].filter(Boolean);
    const unicodeFont = fontCandidates.find(candidate => fs.existsSync(candidate));
    if (unicodeFont) pdf.registerFont('BCUnicode', unicodeFont);
    const bodyFont = unicodeFont ? 'BCUnicode' : 'Helvetica';
    pdf.fontSize(18).font(bodyFont).text(keyOnly ? `ĐÁP ÁN — ${exam.title}` : exam.title, { align: 'center' });
    pdf.moveDown(.4).fontSize(10).font(bodyFont).text(`${exam.subject}${exam.grade ? ` · Lớp ${exam.grade}` : ''} · ${exam.durationMin} phút`, { align: 'center' });
    if (!keyOnly && exam.description) pdf.moveDown().fontSize(10).font(bodyFont).text(exam.description);
    pdf.moveDown();
    exam.questions.forEach((q, i) => {
      if (keyOnly) {
        pdf.font(bodyFont).fontSize(11).fillColor('#4b3b91').text(`Câu ${i + 1} · ${q.points} điểm`);
        pdf.font(bodyFont).fontSize(10).fillColor('#000000').text(q.correctAnswer === null ? 'Chấm thủ công / chưa thiết lập đáp án' : `Đáp án: ${JSON.stringify(q.correctAnswer)}`, { indent: 12 });
        if (q.explanation) pdf.font(bodyFont).fontSize(9).fillColor('#555555').text(`Ghi chú: ${q.explanation}`, { indent: 12 }).fillColor('#000000');
      } else {
        pdf.font(bodyFont).fontSize(11).text(`${i + 1}. [${q.points} điểm] ${q.prompt}`);
        if (Array.isArray(q.options)) q.options.forEach((opt, j) => pdf.font(bodyFont).fontSize(10).text(`${opt.id || String.fromCharCode(65 + j)}. ${opt.text ?? opt.label ?? String(opt)}`, { indent: 16 }));
        if (includeAnswers && q.correctAnswer !== null) pdf.font(bodyFont).fontSize(9).fillColor('#4b3b91').text(`Đáp án: ${JSON.stringify(q.correctAnswer)}`, { indent: 16 }).fillColor('#000000');
      }
      pdf.moveDown(.65);
    });
    pdf.end();
  } else if (format === 'docx') {
    const children = [new Paragraph({ text: keyOnly ? `ĐÁP ÁN — ${exam.title}` : exam.title, heading: HeadingLevel.TITLE }), new Paragraph(`${exam.subject}${exam.grade ? ` · Lớp ${exam.grade}` : ''} · ${exam.durationMin} phút`), ...(!keyOnly ? [new Paragraph(exam.description || '')] : [])];
    exam.questions.forEach((q, i) => {
      if (keyOnly) {
        children.push(new Paragraph({ children: [new TextRun({ text: `Câu ${i + 1} · ${q.points} điểm — `, bold: true }), new TextRun(q.correctAnswer === null ? 'Chấm thủ công / chưa thiết lập đáp án' : `Đáp án: ${JSON.stringify(q.correctAnswer)}`)] }));
        if (q.explanation) children.push(new Paragraph({ children: [new TextRun({ text: `Ghi chú: ${q.explanation}`, italics: true })] }));
      } else {
        children.push(new Paragraph({ children: [new TextRun({ text: `${i + 1}. [${q.points} điểm] `, bold: true }), new TextRun(q.prompt)] }));
        if (Array.isArray(q.options)) q.options.forEach((opt, j) => children.push(new Paragraph(`${opt.id || String.fromCharCode(65 + j)}. ${opt.text ?? opt.label ?? String(opt)}`)));
        if (includeAnswers && q.correctAnswer !== null) children.push(new Paragraph({ children: [new TextRun({ text: `Đáp án: ${JSON.stringify(q.correctAnswer)}`, italics: true, color: '5742A6' })] }));
      }
    });
    const docx = new DocxDocument({ sections: [{ children }] });
    const buffer = await Packer.toBuffer(docx);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}.docx`); res.send(buffer);
  } else return sendError(res, 400, 'Định dạng xuất chỉ hỗ trợ PDF hoặc DOCX.');
}));

// Admin moderation
app.get('/api/admin/overview', requireRole('ADMIN'), asyncRoute(async (_req, res) => {
  const [users, exams, reports, attempts] = await Promise.all([prisma.user.count(), prisma.exam.count(), prisma.report.count({ where: { status: 'OPEN' } }), prisma.attempt.count()]);
  res.json({ users, exams, openReports: reports, attempts });
}));
app.get('/api/admin/reports', requireRole('ADMIN'), asyncRoute(async (_req, res) => {
  const reports = await prisma.report.findMany({ include: { author: { select: { name: true, email: true } }, exam: { select: { id: true, title: true, status: true, visibility: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ reports });
}));
app.patch('/api/admin/reports/:id', requireRole('ADMIN'), asyncRoute(async (req, res) => {
  const status = z.enum(['OPEN', 'REVIEWED', 'RESOLVED']).safeParse(req.body.status);
  if (!status.success) return sendError(res, 400, 'Trạng thái xử lý không hợp lệ.');
  const report = await prisma.report.update({ where: { id: req.params.id }, data: { status: status.data } });
  res.json({ report });
}));
app.get('/api/admin/users', requireRole('ADMIN'), asyncRoute(async (_req, res) => {
  const users = await prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 500 });
  res.json({ users });
}));
app.patch('/api/admin/users/:id/role', requireRole('ADMIN'), asyncRoute(async (req, res) => {
  const role = z.enum(['STUDENT', 'TEACHER', 'ADMIN']).safeParse(req.body.role);
  if (!role.success) return sendError(res, 400, 'Vai trò không hợp lệ.');
  if (req.params.id === req.user.id && role.data !== 'ADMIN') return sendError(res, 400, 'Không thể tự hạ quyền quản trị đang sử dụng.');
  const user = await prisma.user.update({ where: { id: req.params.id }, data: { role: role.data }, select: { id: true, name: true, email: true, role: true } });
  res.json({ user });
}));
app.patch('/api/admin/exams/:id/moderate', requireRole('ADMIN'), asyncRoute(async (req, res) => {
  const action = z.enum(['hide', 'publish']).safeParse(req.body.action);
  if (!action.success) return sendError(res, 400, 'Thao tác không hợp lệ.');
  const exam = await prisma.exam.update({ where: { id: req.params.id }, data: action.data === 'hide' ? { status: 'ARCHIVED', visibility: 'PRIVATE' } : { status: 'PUBLISHED', visibility: 'PUBLIC', publishedAt: new Date() } });
  res.json({ exam });
}));

// Fallback for unknown API routes and static SPA serving.
app.use('/api', (_req, res) => sendError(res, 404, 'API endpoint không tồn tại.'));
const distDir = path.join(rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: NODE_ENV === 'production' ? '1h' : 0 }));
  app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(distDir, 'index.html')));
}
app.use((err, _req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  const status = Number(err.status || err.statusCode) || 500;
  res.status(status).json({ error: status >= 500 ? 'Máy chủ gặp sự cố. Vui lòng thử lại.' : err.message || 'Yêu cầu không hợp lệ.' });
});

const server = app.listen(PORT, () => console.log(`Black Clover ExamHub API listening on :${PORT}`));
const shutdown = async () => { server.close(); await prisma.$disconnect(); process.exit(0); };
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
