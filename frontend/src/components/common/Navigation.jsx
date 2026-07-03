import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const NAV_ITEMS = {
  OPERATOR: [
    { path: '/scan', icon: '📷', label: 'SCAN', desc: 'Link bikes' },
    { path: '/records', icon: '📋', label: 'RECORDS', desc: 'View & Edit' },
    { path: '/export', icon: '📤', label: 'EXPORT', desc: 'Send to Yamaha' },
  ],
  SUPERVISOR: [
    { path: '/scan', icon: '📷', label: 'SCAN', desc: 'Link bikes' },
    { path: '/supervisor', icon: '⚠️', label: 'REVIEW', desc: 'Fix duplicates' },
    { path: '/records', icon: '📋', label: 'RECORDS', desc: 'View & Edit' },
    { path: '/export', icon: '📤', label: 'EXPORT', desc: 'Send to Yamaha' },
    { path: '/models', icon: '🏍️', label: 'MODELS', desc: 'Model Master' },
  ],
  ADMIN: [
    { path: '/scan', icon: '📷', label: 'SCAN', desc: 'Link bikes' },
    { path: '/supervisor', icon: '⚠️', label: 'REVIEW', desc: 'Fix duplicates' },
    { path: '/records', icon: '📋', label: 'RECORDS', desc: 'View & Edit' },
    { path: '/export', icon: '📤', label: 'EXPORT', desc: 'Send to Yamaha' },
    { path: '/models', icon: '🏍️', label: 'MODELS', desc: 'Model Master' },
    { path: '/admin', icon: '⚙️', label: 'ADMIN', desc: 'Settings' },
    { path: '/support', icon: '🔍', label: 'SUPPORT', desc: 'Search & Fix' },
  ],
  SUPPORT: [
    { path: '/support', icon: '🔍', label: 'SEARCH', desc: 'Find records' },
    { path: '/export', icon: '📤', label: 'UPLOADS', desc: 'Retry uploads' },
  ],
};

export default function Navigation({ children }) {
  const { user, logout } = useAuth();
  const items = NAV_ITEMS[user?.role] || [];

  return (
    <div className="app-layout">
      {/* Top Menu Bar */}
      <header className="top-menu-bar">
        <div className="top-menu-left">
          <span className="top-brand">🏭 <strong>Y-Connect</strong> Factory Platform</span>
        </div>
        <nav className="top-menu-nav">
          {items.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `top-menu-link ${isActive ? 'active' : ''}`}
            >
              <span>{item.icon}</span>
              <span className="top-menu-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="top-menu-right">
          <div className="top-user-info">
            <span className="top-user-name">{user?.username}</span>
            <span className="top-user-role">{user?.role}</span>
          </div>
          <button className="top-logout-btn" onClick={logout}>🚪 Logout</button>
        </div>
      </header>

      {/* Main Content (no sidebar) */}
      <main className="main-content-area">
        {children}
      </main>
    </div>
  );
}
