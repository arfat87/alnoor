import Link from 'next/link';

export interface AnnouncementBarProps {
  text: string;
  href?: string;
}

export function AnnouncementBar({ text, href = '/collections/all' }: AnnouncementBarProps) {
  return (
    <div className="storefront-announcement no-print" role="region" aria-label="Store announcement">
      <Link href={href} style={{ color: 'inherit', textDecoration: 'none' }}>
        {text}
      </Link>
    </div>
  );
}
