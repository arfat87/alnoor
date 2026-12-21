import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/db';
import type { BlogPostRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'ALNOOR Journal & Lookbook | Styling & Fabric Guides',
  description:
    'Explore ALNOOR styling lookbooks, winter khaddar guides, chiffon care notes, and unstitched tailoring tips.',
};

export default async function BlogIndexPage(props: {
  searchParams: Promise<{ tag?: string }>;
}) {
  const { tag } = await props.searchParams;
  const activeTag = (tag || '').trim();
  const db = getDb();

  const [allTagsRows, posts] = await Promise.all([
    db.all<{ tag: string }>(
      `SELECT DISTINCT tag FROM blog_posts WHERE is_published = 1 ORDER BY tag ASC`
    ),
    activeTag
      ? db.all<BlogPostRow>(
          `SELECT * FROM blog_posts
           WHERE is_published = 1 AND LOWER(tag) = LOWER(?)
           ORDER BY published_at DESC, id DESC`,
          activeTag
        )
      : db.all<BlogPostRow>(
          `SELECT * FROM blog_posts
           WHERE is_published = 1
           ORDER BY published_at DESC, id DESC`
        ),
  ]);

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', display: 'grid', gap: '32px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px', display: 'grid', gap: '12px' }}>
        <p className="eyebrow">Editorial Journal</p>
        <h1 className="section-title">ALNOOR Lookbook &amp; Textile Notes</h1>
        <p style={{ color: 'var(--color-muted)', maxWidth: '620px' }}>
          Styling inspiration, unstitched yardage advice, and fabric care guides for Pakistani-style ensembles made in India.
        </p>

        {allTagsRows.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingTop: '6px' }}>
            <Link
              href="/blog"
              className={`btn btn-sm ${!activeTag ? 'btn-primary' : 'btn-ghost'}`}
            >
              All Stories
            </Link>
            {allTagsRows.map((row) => (
              <Link
                key={row.tag}
                href={`/blog?tag=${encodeURIComponent(row.tag)}`}
                className={`btn btn-sm ${
                  activeTag.toLowerCase() === row.tag.toLowerCase() ? 'btn-primary' : 'btn-ghost'
                }`}
              >
                {row.tag}
              </Link>
            ))}
          </div>
        )}
      </div>

      {posts.length === 0 ? (
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)' }}>No journal posts found for this category.</p>
          <Link href="/blog" className="btn btn-secondary" style={{ marginTop: '14px' }}>
            View All Articles
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
          {posts.map((post) => (
            <article key={post.id} className="lookbook-card">
              <Link href={`/blog/${post.slug}`} className="lookbook-media" style={{ display: 'block' }}>
                <img
                  src={post.cover_url || '/images/hero-winter.webp'}
                  alt={post.title}
                />
              </Link>
              <div className="lookbook-caption" style={{ padding: '20px', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span className="badge badge-gold">{post.tag}</span>
                  <span style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
                    {new Date(post.published_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                  </span>
                </div>
                <Link
                  href={`/blog/${post.slug}`}
                  className="font-display"
                  style={{ fontSize: '26px', fontWeight: 600, lineHeight: 1.15, color: 'var(--color-maroon)' }}
                >
                  {post.title}
                </Link>
                <p style={{ fontSize: '14px', color: 'var(--color-muted)', lineHeight: 1.55 }}>
                  {post.excerpt}
                </p>
                <Link
                  href={`/blog/${post.slug}`}
                  style={{ fontSize: '14px', fontWeight: 600, color: 'var(--color-maroon)', marginTop: '4px' }}
                >
                  Read Article →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
