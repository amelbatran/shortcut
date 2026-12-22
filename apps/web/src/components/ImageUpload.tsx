'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

/** Picks a picture and uploads it to `endpoint` (PUT, multipart "file"); DELETE removes it. */
export function ImageUpload({
  endpoint,
  url,
  shape,
  label,
  text,
}: {
  endpoint: string;
  url: string | null;
  shape: 'square' | 'wide';
  label: string;
  text: { choose: string; change: string; remove: string; uploading: string; failed: string; hint: string };
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  async function send(method: 'PUT' | 'DELETE', file?: File) {
    setBusy(true);
    setError(null);
    try {
      let body: FormData | undefined;
      if (file) {
        body = new FormData();
        body.append('file', file);
      }
      const res = await fetch(endpoint, { method, body, credentials: 'same-origin' });
      const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message ?? text.failed);
      router.refresh();
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : text.failed);
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? url;
  const box = shape === 'square' ? { width: 96, height: 96, borderRadius: 18 } : { width: '100%', maxWidth: 360, aspectRatio: '16 / 9', borderRadius: 14 };
  return (
    <div className="stack" style={{ ['--gap' as string]: '8px' }}>
      <span className="strong">{label}</span>
      <div className="row" style={{ alignItems: 'flex-end', ['--gap' as string]: '12px' }}>
        <div
          style={{ ...box, background: shown ? `center / cover no-repeat url("${shown}")` : 'var(--line, #e7e2d4)', border: '1px solid var(--line, #e7e2d4)', opacity: busy ? 0.6 : 1 }}
          role="img"
          aria-label={label}
        />
        <div className="row" style={{ ['--gap' as string]: '8px' }}>
          <label htmlFor={id} className="btn btn-ghost btn-sm" aria-disabled={busy}>
            {busy ? text.uploading : shown ? text.change : text.choose}
          </label>
          <input
            ref={input}
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setPreview(URL.createObjectURL(f));
              void send('PUT', f);
            }}
          />
          {url && !busy ? (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void send('DELETE')}>
              {text.remove}
            </button>
          ) : null}
        </div>
      </div>
      <span className="small muted">{text.hint}</span>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
    </div>
  );
}
