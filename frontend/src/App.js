import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import Navigation from './components/common/Navigation';

const Login = lazy(() => import('./components/Login'));
const ScanningConsole = lazy(() => import('./components/ScanningConsole'));
const SupervisorDashboard = lazy(() => import('./components/SupervisorDashboard'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const SupportConsole = lazy(() => import('./components/SupportConsole'));
const RecordsDashboard = lazy(() => import('./components/RecordsDashboard'));
const ExportUpload = lazy(() => import('./components/ExportUpload'));
const ModelMasterPage = lazy(() => import('./components/ModelMasterPage'));

function AppRoutes() {
  const { user } = useAuth();

  const getDefaultRoute = () => {
    if (!user) return '/login';
    switch (user.role) {
      case 'OPERATOR': return '/scan';
      case 'SUPERVISOR': return '/supervisor';
      case 'ADMIN': return '/admin';
      case 'SUPPORT': return '/support';
      default: return '/login';
    }
  };

  if (!user) {
    return (
      <Suspense fallback={<div className="loading">Loading...</div>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Navigation>
      <Suspense fallback={<div className="loading">Loading...</div>}>
        <Routes>
          <Route path="/scan" element={
            <ProtectedRoute roles={['OPERATOR', 'ADMIN', 'SUPERVISOR']}>
              <ScanningConsole />
            </ProtectedRoute>
          } />
          <Route path="/records" element={
            <ProtectedRoute roles={['OPERATOR', 'SUPERVISOR', 'ADMIN']}>
              <RecordsDashboard />
            </ProtectedRoute>
          } />
          <Route path="/export" element={
            <ProtectedRoute roles={['OPERATOR', 'SUPERVISOR', 'ADMIN', 'SUPPORT']}>
              <ExportUpload />
            </ProtectedRoute>
          } />
          <Route path="/models" element={
            <ProtectedRoute roles={['SUPERVISOR', 'ADMIN']}>
              <ModelMasterPage />
            </ProtectedRoute>
          } />
          <Route path="/supervisor" element={
            <ProtectedRoute roles={['SUPERVISOR', 'ADMIN']}>
              <SupervisorDashboard />
            </ProtectedRoute>
          } />
          <Route path="/admin" element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminPanel />
            </ProtectedRoute>
          } />
          <Route path="/support" element={
            <ProtectedRoute roles={['SUPPORT', 'ADMIN']}>
              <SupportConsole />
            </ProtectedRoute>
          } />
          <Route path="/" element={<Navigate to={getDefaultRoute()} replace />} />
          <Route path="/login" element={<Navigate to={getDefaultRoute()} replace />} />
        </Routes>
      </Suspense>
    </Navigation>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
