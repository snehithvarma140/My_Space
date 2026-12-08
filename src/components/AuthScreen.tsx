import React, { useState } from 'react';
import { Flame, Lock, Mail, User, ArrowRight, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AuthScreenProps {
  onSuccess: () => void;
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      if (mode === 'register') {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, fullName: fullName.trim() || 'Learner', timezone }),
        });
      } else {
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
      }
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-[var(--bg-main)]">
      <div className="w-full max-w-md sf-card p-7 sm:p-8 border border-[var(--border-subtle)]">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#398BFF] to-[#65B7FF] flex items-center justify-center shadow-[0_0_24px_rgba(57,139,255,0.45)]">
            <Flame className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">SkillForge</h1>
            <p className="text-xs text-[var(--text-secondary)]">AI-Powered Personal Learning OS</p>
          </div>
        </div>

        <div className="flex gap-2 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] mb-6">
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
              mode === 'register' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
              mode === 'login' ? 'bg-[var(--accent-primary)] text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            Sign In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" aria-hidden="true" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Sharma"
                  className="sf-input w-full pl-9"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="sf-input w-full pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Password
            </label>
            <span id="pwd-hint" className="block text-[11px] text-[var(--text-secondary)] mb-1">
              Minimum 8 characters. Salted scrypt-hashed on the server.
            </span>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-3" aria-hidden="true" />
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                aria-describedby="pwd-hint"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="sf-input w-full pl-9"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#FF647C]/12 border border-[#FF647C]/40 text-[#FF647C] text-xs">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="sf-btn-primary w-full py-2.5 flex items-center justify-center gap-2 text-sm">
            {loading ? 'Please wait...' : mode === 'register' ? 'Initialize Personal OS' : 'Sign In to Workspace'}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 text-[#35C98B] shrink-0" aria-hidden="true" />
          <span>All learning cycles, notes, DSA logs, and keys persist securely in your database.</span>
        </div>
      </div>
    </div>
  );
}
