import type { IncomingMessage, ServerResponse } from 'node:http';

interface CacheEntry {
  html: string;
  blocked: boolean;
  finalUrl: string;
  expiresAt: number;
}

const CACHE_TTL_MS = 90_000;
const MAX_CACHE_ENTRIES = 160;
const FETCH_TIMEOUT_MS = 6_500;

const htmlCache = new Map<string, CacheEntry>();

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function isChallengeOrErrorPage(status: number, html: string): boolean {
  if (status >= 400) return true;
  if (html.trim().length < 250) return true;
  const sample = html.slice(0, 8000).toLowerCase();
  if (
    sample.includes('just a moment...') ||
    sample.includes('attention required! | cloudflare') ||
    sample.includes('cf-browser-verification') ||
    sample.includes('challenge-platform') ||
    sample.includes('sorry, you have been blocked') ||
    sample.includes('performing security verification') ||
    sample.includes('enable javascript and cookies to continue') ||
    sample.includes('ddos-guard') ||
    sample.includes('may be for sale') ||
    sample.includes('domain is for sale') ||
    sample.includes('abovedomains.com') ||
    sample.includes('forsale.min.js') ||
    sample.includes('sedoparking.com') ||
    sample.includes('parkingcrew.net') ||
    sample.includes('bodis.com')
  ) {
    return true;
  }
  return false;
}

function escapeAttr(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildBlockedBridgeHtml(targetUrl: string, cardId: string): string {
  const safeUrl = escapeAttr(targetUrl);
  const safeId = JSON.stringify(cardId);
  const safeHref = JSON.stringify(targetUrl);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    background: #0d1310; color: #f2efe6;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    display: flex; align-items: center; justify-content: center;
  }
  .box {
    text-align: center; padding: 24px; max-width: 420px;
    background: rgba(18, 25, 22, 0.9); border: 1px solid rgba(242, 239, 230, 0.14);
    border-radius: 16px;
  }
  .title { font-size: 16px; font-weight: 600; margin-bottom: 6px; }
  .sub { font-size: 13px; color: #aeb6ae; margin-bottom: 16px; line-height: 1.5; }
  a {
    display: inline-block; padding: 9px 18px; border-radius: 999px;
    background: #e6c677; color: #0e1311; font-size: 13px; font-weight: 600;
    text-decoration: none;
  }
</style>
<script>
  try {
    window.parent.postMessage({ type: 'AV_PROXY_STATUS', id: ${safeId}, url: ${safeHref}, status: 'blocked' }, '*');
  } catch (e) {}
</script>
</head>
<body>
  <div class="box">
    <div class="title">Direct Shield Active</div>
    <div class="sub">This site requires a direct browser session (Cloudflare / anti-bot protection).</div>
    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer">Open Live Site ↗</a>
  </div>
</body>
</html>`;
}

function injectLiveHead(html: string, finalUrl: string, mode: 'card' | 'full', cardId: string): string {
  // Strip meta CSP, X-Frame-Options, and crossorigin/integrity attributes so proxied SPAs load cleanly
  let out = html
    .replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '')
    .replace(/<meta[^>]+http-equiv=["']?X-Frame-Options["']?[^>]*>/gi, '')
    .replace(/\s+crossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '')
    .replace(/\s+integrity=(?:"[^"]*"|'[^']*')/gi, '');

  // If the page provides classic `nomodule` JS fallbacks alongside `type=module` (e.g. AniList / Vue CLI),
  // prefer the non-CORS classic bundles so the live UI boots without cross-origin module CORS blocks
  if (/<script\b[^>]*\bnomodule\b[^>]*>/i.test(out)) {
    out = out
      .replace(/<script\b[^>]*\btype=["']?module["']?[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/(<script\b[^>]*?)\s+nomodule\b(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '$1');
  }

  const baseHref = escapeAttr(finalUrl);
  const safeId = JSON.stringify(cardId);
  const safeUrl = JSON.stringify(finalUrl);

  const cardCss =
    mode === 'card'
      ? `<style id="__av_card_css">
          html, body { scrollbar-width: none !important; -ms-overflow-style: none !important; }
          html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }
        </style>`
      : '';

  const headInject = `<base href="${baseHref}" target="_blank" />
<script id="__av_shim">
(function(){
  try {
    var origPush = history.pushState.bind(history);
    var origReplace = history.replaceState.bind(history);
    history.pushState = function(){ try { return origPush.apply(history, arguments); } catch(e){} };
    history.replaceState = function(){ try { return origReplace.apply(history, arguments); } catch(e){} };
  } catch(e){}
  try {
    window.parent.postMessage({ type: 'AV_PROXY_STATUS', id: ${safeId}, url: ${safeUrl}, status: 'ok' }, '*');
  } catch(e){}
})();
</script>${cardCss}`;

  // Remove any existing <base> tag so ours takes precedence
  out = out.replace(/<base\b[^>]*>/gi, '');

  if (/<head\b[^>]*>/i.test(out)) {
    out = out.replace(/<head\b[^>]*>/i, (m) => `${m}\n${headInject}`);
  } else if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>${headInject}</head>`);
  } else {
    out = `<!doctype html><html><head>${headInject}</head><body>${out}</body></html>`;
  }

  return out;
}

export async function handleProxyRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const rawTarget = reqUrl.searchParams.get('url') || '';
  const mode = reqUrl.searchParams.get('mode') === 'card' ? 'card' : 'full';
  const cardId = reqUrl.searchParams.get('id') || '';

  let parsed: URL;
  try {
    parsed = new URL(rawTarget);
  } catch {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Invalid url parameter');
    return;
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isPrivateHost(parsed.hostname)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Target URL not allowed');
    return;
  }

  const cacheKey = parsed.href;
  const now = Date.now();
  const cached = htmlCache.get(cacheKey);

  if (cached && cached.expiresAt > now) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.setHeader('X-Proxy-Cache', 'HIT');
    if (cached.blocked) {
      res.setHeader('X-Proxy-Blocked', '1');
      res.end(buildBlockedBridgeHtml(cached.finalUrl, cardId));
      return;
    }
    res.end(injectLiveHead(cached.html, cached.finalUrl, mode, cardId));
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const upstream = await fetch(parsed.href, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
      },
    });
    clearTimeout(timer);

    const contentType = upstream.headers.get('content-type') || '';
    const finalUrl = upstream.url || parsed.href;

    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Proxy-Blocked', '1');
      res.end(buildBlockedBridgeHtml(finalUrl, cardId));
      return;
    }

    const rawHtml = await upstream.text();
    const blocked = isChallengeOrErrorPage(upstream.status, rawHtml);

    if (htmlCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = htmlCache.keys().next().value;
      if (oldestKey) htmlCache.delete(oldestKey);
    }

    htmlCache.set(cacheKey, {
      html: blocked ? '' : rawHtml,
      blocked,
      finalUrl,
      expiresAt: now + CACHE_TTL_MS,
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.setHeader('X-Proxy-Cache', 'MISS');

    if (blocked) {
      res.setHeader('X-Proxy-Blocked', '1');
      res.end(buildBlockedBridgeHtml(finalUrl, cardId));
      return;
    }

    res.end(injectLiveHead(rawHtml, finalUrl, mode, cardId));
  } catch {
    clearTimeout(timer);
    if (htmlCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = htmlCache.keys().next().value;
      if (oldestKey) htmlCache.delete(oldestKey);
    }
    htmlCache.set(cacheKey, {
      html: '',
      blocked: true,
      finalUrl: parsed.href,
      expiresAt: now + 30_000,
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Proxy-Blocked', '1');
    res.end(buildBlockedBridgeHtml(parsed.href, cardId));
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleProxyRequest(req, res);
}
