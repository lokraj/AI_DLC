import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ROLE_DEFAULT_ROUTES = {
  OPERATOR: '/scan',
  SUPERVISOR: '/supervisor',
  ADMIN: '/admin',
  SUPPORT: '/support',
};

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({ username: false, password: false });
  const { login } = useAuth();
  const navigate = useNavigate();

  const usernameValid = username.length >= 3;
  const passwordValid = password.length >= 6;
  const formValid = usernameValid && passwordValid;

  const getFieldError = (field) => {
    if (!touched[field]) return '';
    if (field === 'username') {
      if (!username) return 'Username is required';
      if (username.length < 3) return 'Username must be at least 3 characters';
    }
    if (field === 'password') {
      if (!password) return 'Password is required';
      if (password.length < 6) return 'Password must be at least 6 characters';
    }
    return '';
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleUsernameChange = (e) => {
    setUsername(e.target.value);
    if (!touched.username) setTouched((prev) => ({ ...prev, username: true }));
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (!touched.password) setTouched((prev) => ({ ...prev, password: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ username: true, password: true });
    if (!formValid) return;
    setError('');
    setLoading(true);

    try {
      const userData = await login(username, password);
      const defaultRoute = ROLE_DEFAULT_ROUTES[userData.role] || '/';
      navigate(defaultRoute, { replace: true });
    } catch (err) {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.error ||
        'Login failed. Please check your credentials.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const usernameError = getFieldError('username');
  const passwordError = getFieldError('password');

  return (
    <div className="login-container">
      <form className="login-form" onSubmit={handleSubmit} aria-labelledby="login-heading" noValidate>
        <div className="login-brand">
          <span className="login-brand-icon">🏭</span>
          <h1 id="login-heading">Yamaha Y-Connect</h1>
          <p className="login-subtitle">Factory Integration Platform</p>
        </div>

        {error && (
          <div className="error-banner" role="alert" aria-live="polite">
            <span className="error-banner-icon">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <div className="field-group">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            type="text"
            placeholder="👤  Enter username"
            value={username}
            onChange={handleUsernameChange}
            onBlur={() => handleBlur('username')}
            required
            minLength={3}
            autoComplete="username"
            autoFocus
            disabled={loading}
            aria-required="true"
            aria-invalid={!!usernameError}
            aria-describedby={usernameError ? 'username-error' : undefined}
            className={usernameError ? 'input-error' : touched.username && usernameValid ? 'input-valid' : ''}
          />
          {usernameError && (
            <span id="username-error" className="field-validation-error" role="alert">
              {usernameError}
            </span>
          )}
        </div>

        <div className="field-group">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="🔒  Enter password"
            value={password}
            onChange={handlePasswordChange}
            onBlur={() => handleBlur('password')}
            required
            minLength={6}
            autoComplete="current-password"
            disabled={loading}
            aria-required="true"
            aria-invalid={!!passwordError}
            aria-describedby={passwordError ? 'password-error' : undefined}
            className={passwordError ? 'input-error' : touched.password && passwordValid ? 'input-valid' : ''}
          />
          {passwordError && (
            <span id="password-error" className="field-validation-error" role="alert">
              {passwordError}
            </span>
          )}
        </div>

        <button
          type="submit"
          className="btn-login"
          disabled={loading || !formValid}
          aria-busy={loading}
        >
          {loading ? '⏳ Signing in...' : 'Sign In'}
        </button>
      </form>
    </div>
  );
}
