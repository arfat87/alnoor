import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDb } from '@/db';
import type { BlogPostRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const db = getDb();
  const post = await db.get<Pick<BlogPostRow, 'title' | 'excerpt'>>(
    `SELECT title, excerpt FROM blog_posts WHERE slug = ? AND is_published = 1 LIMIT 1`,
    slug
  );

  if (!post) {
    return { title: 'Article Not Found | ALNOOR' };
  }
  return {
    title: `${post.title} | ALNOOR Journal`,
    description: post.excerpt,
  };
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function renderMarkdownBlocks(md: string): React.ReactNode {
  const blocks = md.split(/\n\n+/);
  return blocks.map((rawBlock, idx) => {
    const block = rawBlock.trim();
    if (!block) return null;
    if (block.startsWith('### ')) {
      return (
        <h3
          key={idx}
          className="font-display"
          style={{ fontSize: '26px', color: 'var(--color-maroon)', marginTop: '12px' }}
        >
          {block.slice(4)}
        </h3>
      );
    }
    if (block.startsWith('## ')) {
      return (
        <h2
          key={idx}
          className="font-display"
          style={{ fontSize: '32px', color: 'var(--color-maroon)', marginTop: '12px' }}
        >
          {block.slice(3)}
        </h2>
      );
    }
    return (
      <p key={idx} style={{ fontSize: '16px', lineHeight: 1.75, color: 'var(--color-ink)' }}>
        {renderInlineBold(block)}
      </p>
    );
  });
}

export default async function BlogArticlePage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const db = getDb();

  const post = await db.get<BlogPostRow>(
    `SELECT * FROM blog_posts WHERE slug = ? AND is_published = 1 LIMIT 1`,
    slug
  );

  if (!post) {
    notFound();
  }

  const related = await db.all<
    Pick<BlogPostRow, 'id' | 'slug' | 'title' | 'excerpt' | 'cover_url' | 'tag' | 'published_at'>
  >(
    `SELECT id, slug, title, excerpt, cover_url, tag, published_at
     FROM blog_posts
     WHERE is_published = 1 AND id != ?
     ORDER BY published_at DESC, id DESC
     LIMIT 2`,
    post.id
  );

  return (
    <div className="container" style={{ paddingBlock: '44px 80px', maxWidth: '880px', display: 'grid', gap: '32px' }}>
      <div>
        <Link href="/blog" style={{ fontSize: '14px', color: 'var(--color-maroon)', fontWeight: 600 }}>
          ← Back to ALNOOR Journal
        </Link>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '16px', flexWrap: 'wrap' }}>
          <span className="badge badge-gold">{post.tag}</span>
          <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
            Published {new Date(post.published_at).toLocaleDateString('en-IN', { dateStyle: 'long' })}
          </span>
        </div>
        <h1 className="section-title" style={{ marginTop: '12px' }}>
          {post.title}
        </h1>
        <p style={{ fontSize: '18px', color: 'var(--color-muted)', marginTop: '10px', lineHeight: 1.55 }}>
          {post.excerpt}
        </p>
      </div>

      <div
        style={{
          maxWidth: '520px',
          aspectRatio: '3 / 4',
          overflow: 'hidden',
          border: '1px solid var(--color-border-cream)',
          backgroundColor: 'var(--swatch-khaddar)',
        }}
      >
        <img
          src={post.cover_url || '/images/hero-winter.webp'}
          alt={post.title}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>

      <article className="surface-card" style={{ display: 'grid', gap: '14px', padding: '32px' }}>
        {renderMarkdownBlocks(post.content_md)}
      </article>

      {related.length > 0 && (
        <section style={{ display: 'grid', gap: '16px', paddingTop: '12px' }}>
          <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
            More from the ALNOOR Journal
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            {related.map((r) => (
              <Link key={r.id} href={`/blog/${r.slug}`} className="surface-card" style={{ display: 'grid', gap: '8px' }}>
                <span className="badge badge-gold" style={{ justifySelf: 'start' }}>{r.tag}</span>
                <strong className="font-display" style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
                  {r.title}
                </strong>
                <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>{r.excerpt}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
