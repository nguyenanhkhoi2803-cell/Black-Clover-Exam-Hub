import React from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/AuthContext';
import AppShell from './components/AppShell';
import { Loading } from './components/Ui';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import DashboardPage from './pages/DashboardPage';
import LibraryPage from './pages/LibraryPage';
import ExamEditorPage from './pages/ExamEditorPage';
import UploadPage from './pages/UploadPage';
import ExamDetailPage from './pages/ExamDetailPage';
import TakeExamPage from './pages/TakeExamPage';
import ResultsPage from './pages/ResultsPage';
import ClassesPage from './pages/ClassesPage';
import AdminPage from './pages/AdminPage';

function Protected({ children, roles }) {
  const { user, loading } = useAuth(); const location = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children || <Outlet />;
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="app-loading"><Loading label="Đang mở Grimoire..." /></div>;
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/" element={<Protected><AppShell /></Protected>}>
      <Route index element={<DashboardPage />} />
      <Route path="library" element={<LibraryPage />} />
      <Route path="create" element={<Protected roles={['TEACHER', 'ADMIN']}><ExamEditorPage /></Protected>} />
      <Route path="exams/:id/edit" element={<Protected roles={['TEACHER', 'ADMIN']}><ExamEditorPage /></Protected>} />
      <Route path="exams/:id" element={<ExamDetailPage />} />
      <Route path="upload" element={<Protected roles={['TEACHER', 'ADMIN']}><UploadPage /></Protected>} />
      <Route path="take/:code" element={<TakeExamPage />} />
      <Route path="results" element={<ResultsPage />} />
      <Route path="classes" element={<ClassesPage />} />
      <Route path="admin" element={<Protected roles={['ADMIN']}><AdminPage /></Protected>} />
    </Route>
    <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
  </Routes>;
}
