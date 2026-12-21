'use client';

import { useState } from 'react';

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="row" style={{ flexWrap: 'nowrap' }}>
      <input className="input grow" readOnly value={url} aria-label="Booking link" onFocus={(e) => e.target.select()} />
      <button type="button" className="btn btn-dark" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
