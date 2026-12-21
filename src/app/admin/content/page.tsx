'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { AdminImageUploader } from '@/components/admin/AdminImageUploader';
import ShopTheLookEditor, {
  type CatalogProductOption,
} from '@/components/admin/ShopTheLookEditor';
import { formatDate } from '@/components/admin/admin-utils';
import { normalizeShopTheLookConfig } from '@/lib/shop-the-look';
import type { BlogPostRow } from '@/types/domain';

interface ContentBlockItem {
  key: string;
  title: string;
  body_json: string;
  body: Record<string, unknown>;
  updated_at: string;
}

export default function AdminContentPage() {
  const [blocks, setBlocks] = useState<ContentBlockItem[]>([]);
  const [blogPosts, setBlogPosts] = useState<BlogPostRow[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProductOption[]>([]);
  const [activeTab, setActiveTab] = useState<'blocks' | 'shop_the_look' | 'blog'>('blocks');

  // Block editor state
  const [selectedKey, setSelectedKey] = useState<string>('announcement_bar');
  const selectedKeyRef = useRef<string>('announcement_bar');
  const [blockTitle, setBlockTitle] = useState('');
  const [blockJsonText, setBlockJsonText] = useState('{}');

  // Friendly shortcut fields for announcement_bar & hero
  const [annText, setAnnText] = useState('');
  const [annHref, setAnnHref] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('/images/hero-winter.webp');
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroSubcopy, setHeroSubcopy] = useState('');
  const [heroOfferTitle, setHeroOfferTitle] = useState('');
  const [heroOfferSubtitle, setHeroOfferSubtitle] = useState('');
  const [heroOfferBadge, setHeroOfferBadge] = useState('');
  const [heroCraftEyebrow, setHeroCraftEyebrow] = useState('');
  const [heroCraftCopy, setHeroCraftCopy] = useState('');

  // Blog editor state
  const [editingBlogId, setEditingBlogId] = useState<number | null>(null);
  const [blogTitle, setBlogTitle] = useState('');
  const [blogSlug, setBlogSlug] = useState('');
  const [blogTag, setBlogTag] = useState('Lookbook');
  const [blogCover, setBlogCover] = useState('/images/hero-winter.webp');
  const [blogExcerpt, setBlogExcerpt] = useState('');
  const [blogContentMd, setBlogContentMd] = useState('');
  const [blogPublished, setBlogPublished] = useState(true);

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectBlock = useCallback((block: ContentBlockItem) => {
    selectedKeyRef.current = block.key;
    setSelectedKey(block.key);
    setBlockTitle(block.title);
    setBlockJsonText(JSON.stringify(block.body, null, 2));
    if (block.key === 'announcement_bar') {
      setAnnText(String(block.body.text ?? ''));
      setAnnHref(String(block.body.href ?? '/collections/all'));
    }
    if (block.key === 'hero') {
      setHeroImageUrl(String(block.body.imageUrl ?? '/images/hero-winter.webp'));
      setHeroHeadline(String(block.body.headline ?? ''));
      setHeroSubcopy(String(block.body.subcopy ?? ''));
      setHeroOfferTitle(String(block.body.offerTitle ?? ''));
      setHeroOfferSubtitle(String(block.body.offerSubtitle ?? ''));
      setHeroOfferBadge(String(block.body.offerBadge ?? ''));
      setHeroCraftEyebrow(String(block.body.craftEyebrow ?? ''));
      setHeroCraftCopy(String(block.body.craftCopy ?? ''));
    }
  }, []);

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/content', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load content');
        return;
      }
      const list: ContentBlockItem[] = data.blocks || [];
      setBlocks(list);
      setBlogPosts(data.blogPosts || []);
      setCatalogProducts(data.catalogProducts || []);
      const found = list.find((b) => b.key === selectedKeyRef.current) ?? list[0];
      if (found) selectBlock(found);
    } catch {
      setError('Network error loading content');
    } finally {
      setLoading(false);
    }
  }, [selectBlock]);

  useEffect(() => {
    void loadContent();
  }, [loadContent]);

  const shopTheLookBlock = useMemo(
    () => blocks.find((b) => b.key === 'shop_the_look'),
    [blocks]
  );

  const shopTheLookConfig = useMemo(
    () => normalizeShopTheLookConfig(shopTheLookBlock?.body),
    [shopTheLookBlock]
  );

  const handleSaveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      let bodyObj = JSON.parse(blockJsonText);
      if (selectedKey === 'announcement_bar') {
        bodyObj = { ...bodyObj, text: annText, href: annHref };
      } else if (selectedKey === 'hero') {
        bodyObj = {
          ...bodyObj,
          imageUrl: heroImageUrl.trim() || '/images/hero-winter.webp',
          headline: heroHeadline,
          subcopy: heroSubcopy,
          offerTitle: heroOfferTitle,
          offerSubtitle: heroOfferSubtitle,
          offerBadge: heroOfferBadge,
          craftEyebrow: heroCraftEyebrow,
          craftCopy: heroCraftCopy,
        };
      }

      const res = await fetch('/api/admin/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: selectedKey,
          title: blockTitle.trim(),
          body: bodyObj,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update content block');
        return;
      }
      setFeedback(`Updated "${selectedKey}" content block.`);
      const updatedList: ContentBlockItem[] = data.blocks || [];
      setBlocks(updatedList);
      const updatedBlock = updatedList.find((b) => b.key === selectedKey);
      if (updatedBlock) selectBlock(updatedBlock);
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Invalid JSON syntax in block body' : 'Error saving block');
    } finally {
      setSaving(false);
    }
  };

  const resetBlogForm = () => {
    setEditingBlogId(null);
    setBlogTitle('');
    setBlogSlug('');
    setBlogTag('Lookbook');
    setBlogCover('/images/hero-winter.webp');
    setBlogExcerpt('');
    setBlogContentMd('');
    setBlogPublished(true);
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = {
        ...(blogSlug.trim() ? { slug: blogSlug.trim() } : {}),
        title: blogTitle.trim(),
        tag: blogTag.trim(),
        coverUrl: blogCover.trim(),
        excerpt: blogExcerpt.trim(),
        contentMd: blogContentMd.trim(),
        isPublished: blogPublished,
      };
      const url = editingBlogId
        ? `/api/admin/content/blog/${editingBlogId}`
        : '/api/admin/content/blog';
      const res = await fetch(url, {
        method: editingBlogId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save blog post');
        return;
      }
      setFeedback(`Lookbook article "${data.blogPost.title}" saved.`);
      resetBlogForm();
      await loadContent();
    } catch {
      setError('Network error saving blog post');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBlog = async (id: number, title: string) => {
    const res = await fetch(`/api/admin/content/blog/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback(`Deleted article "${title}".`);
      if (editingBlogId === id) resetBlogForm();
      await loadContent();
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 10 · Editorial CMS</div>
          <h1 className="admin-page-title">Content Blocks &amp; Lookbook Journal</h1>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-tabs">
        <button
          type="button"
          className={`admin-tab ${activeTab === 'blocks' ? 'active' : ''}`}
          onClick={() => setActiveTab('blocks')}
        >
          Storefront Content Blocks ({blocks.length})
        </button>
        <button
          type="button"
          className={`admin-tab ${activeTab === 'shop_the_look' ? 'active' : ''}`}
          onClick={() => setActiveTab('shop_the_look')}
        >
          Shop the Look &amp; Bundle ({shopTheLookConfig.pieces.length})
        </button>
        <button
          type="button"
          className={`admin-tab ${activeTab === 'blog' ? 'active' : ''}`}
          onClick={() => setActiveTab('blog')}
        >
          Lookbook &amp; Blog Posts ({blogPosts.length})
        </button>
      </div>

      {loading ? (
        <div className="surface-card">Loading CMS content...</div>
      ) : activeTab === 'shop_the_look' ? (
        <ShopTheLookEditor
          initialConfig={shopTheLookConfig}
          catalogProducts={catalogProducts}
          onSaved={(updatedBlocks) => {
            setBlocks(updatedBlocks);
            const refreshedSelected = updatedBlocks.find((b) => b.key === selectedKeyRef.current);
            if (refreshedSelected) selectBlock(refreshedSelected);
          }}
        />
      ) : activeTab === 'blocks' ? (
        <div className="admin-grid-2">
          <div className="surface-card" style={{ display: 'grid', gap: 8 }}>
            <h2 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
              Editable Blocks
            </h2>
            {blocks.map((b) => (
              <button
                key={b.key}
                type="button"
                className={`btn btn-sm ${
                  selectedKey === b.key ? 'btn-primary' : 'btn-ghost'
                }`}
                style={{ justifyContent: 'space-between' }}
                onClick={() => selectBlock(b)}
              >
                <span>{b.title}</span>
                <span style={{ fontSize: 11, opacity: 0.8 }}>{b.key}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSaveBlock} className="surface-card" style={{ display: 'grid', gap: 12 }}>
            <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
              Edit: {selectedKey}
            </h2>
            <div className="form-group">
              <label className="form-label">Block Title</label>
              <input
                className="form-input"
                value={blockTitle}
                onChange={(e) => setBlockTitle(e.target.value)}
              />
            </div>

            {selectedKey === 'announcement_bar' && (
              <>
                <div className="form-group">
                  <label className="form-label">Announcement Text</label>
                  <input
                    className="form-input"
                    value={annText}
                    onChange={(e) => setAnnText(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Link Href</label>
                  <input
                    className="form-input"
                    value={annHref}
                    onChange={(e) => setAnnHref(e.target.value)}
                  />
                </div>
              </>
            )}

            {selectedKey === 'shop_the_look' && (
              <div className="stl-callout-box">
                <div>
                  <div className="eyebrow">Visual Spotlight &amp; Hotspot Builder</div>
                  <p style={{ fontSize: 14, color: 'var(--color-muted)', marginTop: 4 }}>
                    Place hotspot pins directly on the lookbook photo, add/reorder pieces, link
                    catalog products, and configure the bundle offer visually.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveTab('shop_the_look')}
                >
                  Open Visual Shop the Look &amp; Piece Editor &rarr;
                </button>
              </div>
            )}

            {selectedKey === 'hero' && (
              <>
                <div className="form-group">
                  <AdminImageUploader
                    label="Hero Editorial Image"
                    value={heroImageUrl}
                    onChange={(nextUrl) => {
                      setHeroImageUrl(nextUrl);
                      try {
                        const parsed = JSON.parse(blockJsonText);
                        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                          setBlockJsonText(
                            JSON.stringify({ ...parsed, imageUrl: nextUrl }, null, 2)
                          );
                        }
                      } catch {
                        // Keep raw JSON text untouched if user is mid-edit
                      }
                    }}
                    compact
                    previewAspect="landscape"
                    hint="Upload homepage hero banner from your computer · PNG, JPG, WebP, GIF, AVIF · Max 8 MB"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Hero Headline</label>
                  <input
                    className="form-input"
                    value={heroHeadline}
                    onChange={(e) => setHeroHeadline(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Hero Subcopy</label>
                  <textarea
                    className="form-textarea"
                    style={{ minHeight: 72 }}
                    value={heroSubcopy}
                    onChange={(e) => setHeroSubcopy(e.target.value)}
                  />
                </div>
                <div className="stl-settings-grid">
                  <div className="form-group">
                    <label className="form-label">Hero Offer Title</label>
                    <input
                      className="form-input"
                      value={heroOfferTitle}
                      onChange={(e) => setHeroOfferTitle(e.target.value)}
                      placeholder="Flat ₹200 Off Winter Launch"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Hero Offer Badge</label>
                    <input
                      className="form-input"
                      value={heroOfferBadge}
                      onChange={(e) => setHeroOfferBadge(e.target.value)}
                      placeholder="CODE: WINTER200"
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Hero Offer Subtitle</label>
                  <input
                    className="form-input"
                    value={heroOfferSubtitle}
                    onChange={(e) => setHeroOfferSubtitle(e.target.value)}
                    placeholder="Valid on orders above ₹2,499 · Free Pan-India shipping"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Craft Card Eyebrow</label>
                  <input
                    className="form-input"
                    value={heroCraftEyebrow}
                    onChange={(e) => setHeroCraftEyebrow(e.target.value)}
                    placeholder="House of ALNOOR · Atelier Craft"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Craft Card Copy</label>
                  <textarea
                    className="form-textarea"
                    style={{ minHeight: 68 }}
                    value={heroCraftCopy}
                    onChange={(e) => setHeroCraftCopy(e.target.value)}
                    placeholder="Hand-finished pure winter khaddar, zari borders, and breathable silhouettes."
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label">Structured Body JSON</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 200, fontFamily: 'monospace', fontSize: 12 }}
                value={blockJsonText}
                onChange={(e) => setBlockJsonText(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Content Block'}
            </button>
          </form>
        </div>
      ) : (
        <div className="admin-grid-2">
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Article</th>
                  <th>Tag / Status</th>
                  <th>Published</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {blogPosts.map((post) => (
                  <tr key={post.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{post.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>/{post.slug}</div>
                    </td>
                    <td>
                      <span className="badge badge-gold">{post.tag}</span>{' '}
                      <span className={post.is_published ? 'badge badge-success' : 'badge badge-neutral'}>
                        {post.is_published ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>{formatDate(post.published_at)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditingBlogId(post.id);
                            setBlogTitle(post.title);
                            setBlogSlug(post.slug);
                            setBlogTag(post.tag);
                            setBlogCover(post.cover_url);
                            setBlogExcerpt(post.excerpt);
                            setBlogContentMd(post.content_md);
                            setBlogPublished(post.is_published === 1);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--color-danger)' }}
                          onClick={() => void handleDeleteBlog(post.id, post.title)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={handleSaveBlog} className="surface-card" style={{ display: 'grid', gap: 12 }}>
            <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
              {editingBlogId ? 'Edit Lookbook Post' : 'Publish Lookbook Post'}
            </h2>
            <div className="form-group">
              <label className="form-label">Title *</label>
              <input
                className="form-input"
                required
                value={blogTitle}
                onChange={(e) => setBlogTitle(e.target.value)}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Slug (optional)</label>
                <input
                  className="form-input"
                  value={blogSlug}
                  onChange={(e) => setBlogSlug(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Tag</label>
                <input
                  className="form-input"
                  value={blogTag}
                  onChange={(e) => setBlogTag(e.target.value)}
                />
              </div>
            </div>
            <div className="form-group">
              <AdminImageUploader
                label="Cover Image"
                value={blogCover}
                onChange={setBlogCover}
                compact
                previewAspect="landscape"
                hint="Upload Lookbook / Blog cover photo from your computer · PNG, JPG, WebP, GIF, AVIF · Max 8 MB"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Excerpt *</label>
              <textarea
                className="form-textarea"
                required
                style={{ minHeight: 68 }}
                value={blogExcerpt}
                onChange={(e) => setBlogExcerpt(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Markdown Content *</label>
              <textarea
                className="form-textarea"
                required
                style={{ minHeight: 160 }}
                value={blogContentMd}
                onChange={(e) => setBlogContentMd(e.target.value)}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={blogPublished}
                onChange={(e) => setBlogPublished(e.target.checked)}
              />
              Published
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : editingBlogId ? 'Update Article' : 'Publish Article'}
              </button>
              {editingBlogId && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetBlogForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </>
  );
}
