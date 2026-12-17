import { NextRequest, NextResponse } from 'next/server';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function buildCspHeader(): string {
  const isDev = process.env.NODE_ENV !== 'production';
  const scriptSrc = isDev
    ? "'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com"
    : "'self' 'unsafe-inline' https://checkout.razorpay.com";

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.supabase.co https://checkout.razorpay.com https://api.razorpay.com",
    "font-src 'self' data:",
    "connect-src 'self' https://checkout.razorpay.com https://api.razorpay.com https://lumberjack.razorpay.com https://*.supabase.co",
    "frame-src 'self' https://checkout.razorpay.com https://api.razorpay.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function applySecurityHeaders(request: NextRequest, response: NextResponse): NextResponse {
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('Content-Security-Policy', buildCspHeader());

  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const isHttps =
    request.nextUrl.protocol === 'https:' || forwardedProto === 'https';

  if (isHttps) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }

  return response;
}

function extractHostname(rawHost: string | null): string | null {
  if (!rawHost) return null;
  const first = rawHost.split(',')[0]?.trim();
  if (!first) return null;
  try {
    return new URL(`http://${first}`).hostname.toLowerCase();
  } catch {
    return first.replace(/:\d+$/, '').toLowerCase() || null;
  }
}

function getAllowedHostnames(request: NextRequest): Set<string> {
  const allowed = new Set<string>();

  const hostHeader = extractHostname(request.headers.get('host'));
  if (hostHeader) allowed.add(hostHeader);

  const forwardedHost = extractHostname(request.headers.get('x-forwarded-host'));
  if (forwardedHost) allowed.add(forwardedHost);

  if (request.nextUrl.hostname) {
    allowed.add(request.nextUrl.hostname.toLowerCase());
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      allowed.add(new URL(siteUrl).hostname.toLowerCase());
    } catch {
      // Ignore invalid NEXT_PUBLIC_SITE_URL
    }
  }

  return allowed;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // M3: CSRF Origin Guard on mutating /api/* requests (excluding Razorpay webhook)
  if (
    pathname.startsWith('/api/') &&
    !pathname.startsWith('/api/webhooks/razorpay') &&
    MUTATING_METHODS.has(request.method.toUpperCase())
  ) {
    const originHeader = request.headers.get('origin')?.trim();
    if (originHeader) {
      let originHostname: string | null = null;
      try {
        originHostname = new URL(originHeader).hostname.toLowerCase();
      } catch {
        originHostname = null;
      }

      const allowedHosts = getAllowedHostnames(request);
      if (!originHostname || !allowedHosts.has(originHostname)) {
        return applySecurityHeaders(
          request,
          NextResponse.json({ error: 'Invalid request origin' }, { status: 403 })
        );
      }
    }
  }

  return applySecurityHeaders(request, NextResponse.next());
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
