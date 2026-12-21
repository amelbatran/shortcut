import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="container narrow page stack center">
      <h1>Not found</h1>
      <p className="muted">That page does not exist, or you do not have access to it.</p>
      <div><Link className="btn btn-dark" href="/">Go to Shortcut</Link></div>
    </div>
  );
}
