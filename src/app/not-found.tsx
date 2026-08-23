import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="view" style={{ justifyContent: 'center', textAlign: 'center', gap: '12px' }}>
      <h1 style={{ margin: 0, fontSize: '2rem' }}>Page not found</h1>
      <p style={{ margin: 0, color: 'var(--muted)' }}>The page you requested could not be found.</p>
      <Link className="btn btn-primary" href="/" style={{ maxWidth: '220px', marginTop: '8px' }}>
        Back to home
      </Link>
    </main>
  );
}
