'use client';

import { useState } from 'react';
import { api } from '@/lib/client-api';

/** Two-step phone sign-in: send a code, then type it. Calls onDone once signed in. */
export function PhoneSignIn({ onDone, askName = true, title = 'Sign in with your phone' }: { onDone: () => void; askName?: boolean; title?: string }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await api<{ phone: string; devCode?: string }>('/api/v1/auth/request-code', { method: 'POST', body: { phone } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setPhone(r.data.phone);
    setDevCode(r.data.devCode ?? null);
    setStep('code');
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await api('/api/v1/auth/verify', { method: 'POST', body: { phone, code, ...(name.trim() ? { name: name.trim() } : {}) } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }

  return step === 'phone' ? (
    <form className="stack" onSubmit={send}>
      <h2>{title}</h2>
      <p className="muted small">We text you a 6-digit code. No password needed.</p>
      <label className="field">
        <span>Mobile number</span>
        <input className="input" type="tel" autoComplete="tel" inputMode="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(555) 123-4567" />
      </label>
      {askName ? (
        <label className="field">
          <span>Your name <span className="muted">(so the barber knows who to expect)</span></span>
          <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" />
        </label>
      ) : null}
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Sending…' : 'Text me a code'}</button>
    </form>
  ) : (
    <form className="stack" onSubmit={verify}>
      <h2>Enter your code</h2>
      <p className="muted small">Sent to {phone}. <button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer', color: 'var(--accent)', fontWeight: 600 }} onClick={() => setStep('phone')}>Change number</button></p>
      {devCode ? <p className="alert alert-warn">Development mode: no SMS is sent. Your code is <b>{devCode}</b>.</p> : null}
      <label className="field">
        <span>6-digit code</span>
        <input className="input" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ letterSpacing: '0.3em', fontSize: 20 }} />
      </label>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="btn btn-dark btn-block" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
    </form>
  );
}
