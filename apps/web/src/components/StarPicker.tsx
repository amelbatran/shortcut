'use client';

import { useState } from 'react';

export function StarPicker({ name }: { name: string }) {
  const [value, setValue] = useState(5);
  return (
    <fieldset className="rating-input" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="sr-only">Rating</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= value ? 'on' : ''}>
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => setValue(n)} />
          <span aria-hidden>★</span>
          <span className="sr-only">{n} star{n > 1 ? 's' : ''}</span>
        </label>
      ))}
    </fieldset>
  );
}
