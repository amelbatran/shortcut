'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="container narrow page stack center">
      <h1>Something went wrong</h1>
      <p className="muted">Sorry about that. Try again, and if it keeps happening, let us know.</p>
      <div><button className="btn btn-dark" onClick={reset}>Try again</button></div>
    </div>
  );
}
