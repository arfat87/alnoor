import Link from 'next/link';
import '@/styles/storefront.css';

export default function NotFound() {
  return (
    <div className="storefront-shell">
      <header className="storefront-header">
        <div className="header-inner">
          <Link href="/" className="wordmark">
            ALNOOR
          </Link>
          <div style={{ display: 'flex', gap: 12 }}>
            <Link href="/collections/all" className="btn btn-secondary btn-sm">
              Shop All
            </Link>
          </div>
        </div>
      </header>

      <main className="storefront-main">
        <section
          className="section-block"
          style={{ paddingTop: 96, paddingBottom: 96, textAlign: 'center', maxWidth: 680 }}
        >
          <p className="eyebrow">404 · Page Not Found</p>
          <h1
            className="hero-title"
            style={{ fontSize: 'clamp(36px, 5vw, 56px)', marginTop: 12 }}
          >
            This silhouette could not be found.
          </h1>
          <p
            style={{
              margin: '20px auto 32px',
              color: 'var(--color-muted)',
              fontSize: 17,
              maxWidth: 520,
            }}
          >
            The page or outfit you are looking for may have moved or sold out. Explore our
            latest khaddar, chiffon and Swiss lawn collections crafted in India.
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            <Link href="/" className="btn btn-primary">
              Back to Homepage
            </Link>
            <Link href="/collections/new-arrivals" className="btn btn-secondary">
              New Arrivals
            </Link>
            <Link href="/collections/winter" className="btn btn-ghost">
              Winter Edit
            </Link>
            <Link href="/search" className="btn btn-ghost">
              Search Catalogue
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
