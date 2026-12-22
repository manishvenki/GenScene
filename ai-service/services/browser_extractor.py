"""Multi-layer Playwright browser rendering & structured website intelligence extractor.

Complementary extraction layers (zero site-specific hardcoded selectors):
  1. Real Chromium rendering (Playwright) with progressive scrolling for lazy-loaded content
     and gentle cookie-banner dismissal.
  2. Structured data: JSON-LD / Schema.org (Product, ItemList, CollectionPage, BreadcrumbList,
     Organization, Article), Open Graph, Twitter Cards, canonical URLs.
  3. Semantic DOM: headings, paragraphs, tables, lists, promotional banners, visible item counts,
     generic repeated product-card parsing (prices, original prices, discounts, descriptions).
  4. Visual asset extraction: logos, hero banners, product photographs, dimensions, alt text.
  5. Internal link discovery for bounded multi-page crawling.

Respects access boundaries: never bypasses CAPTCHAs, logins, or anti-bot gates.
"""
from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse

import sys as _sys
_AI_ROOT = str(Path(__file__).resolve().parent.parent)
if _AI_ROOT not in _sys.path:
    _sys.path.insert(0, _AI_ROOT)

from config import settings


_EXTRACT_JS = r"""
() => {
  const cleanText = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const absUrl = (href) => {
    if (!href) return '';
    try { return new URL(href, location.href).href; } catch { return ''; }
  };

  // Detect anti-bot / CAPTCHA gates honestly
  const titleLower = (document.title || '').toLowerCase();
  const bodyLow = (document.body?.innerText || '').slice(0, 1500).toLowerCase();
  const isBlocked =
    /access denied|captcha|verify you are human|just a moment\.\.\.|attention required/.test(titleLower) ||
    /please verify you are a human|cf-turnstile|recaptcha/.test(bodyLow);

  // Meta / OG / Twitter
  const meta = {};
  document.querySelectorAll('meta[name], meta[property]').forEach((m) => {
    const key = m.getAttribute('property') || m.getAttribute('name');
    const val = m.getAttribute('content');
    if (key && val && !meta[key]) meta[key] = cleanText(val);
  });
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';

  // JSON-LD scripts
  const jsonLd = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      const parsed = JSON.parse(s.textContent || '');
      if (parsed) jsonLd.push(parsed);
    } catch {}
  });

  // Headings
  const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
    .map((h) => cleanText(h.innerText))
    .filter((t) => t.length >= 2 && t.length <= 180)
    .slice(0, 30);

  // Breadcrumbs (DOM fallback)
  const domBreadcrumbs = Array.from(
    document.querySelectorAll('[aria-label*="breadcrumb" i] a, [aria-label*="breadcrumb" i] li, .breadcrumb a, .breadcrumb li, .breadcrumbs a')
  )
    .map((el) => cleanText(el.innerText))
    .filter((t) => t.length > 0 && t.length < 60);

  // Promotional / offer banners
  const promoRegex = /\b(off|cashback|discount|flat\s*[\₹\$€£]?\s*\d+|free\s+shipping|sale|promo|offer)\b/i;
  const promoBanners = [];
  const promoSeen = new Set();
  document.querySelectorAll('header div, .announcement, .promo, .banner, .offer, [class*="banner" i], [class*="promo" i], [class*="ticker" i]').forEach((el) => {
    if (el.children.length > 4) return;
    const t = cleanText(el.innerText);
    if (t.length >= 16 && t.length <= 220 && promoRegex.test(t) && !promoSeen.has(t.toLowerCase())) {
      promoSeen.add(t.toLowerCase());
      promoBanners.push(t);
    }
  });

  // Visible item count (e.g., "274 items found", "Showing 24 of 274 results", "Accessories (274)")
  const fullInner = document.body?.innerText || '';
  let reportedItemCount = null;
  let reportedItemCountText = '';
  const countMatches = [
    fullInner.match(/\b(\d[\d,]*)\s+(?:items?|products?|results?)\s*(?:found|available|total)?\b/i),
    fullInner.match(/showing\s+\d+\s*(?:[-–]\s*\d+)?\s+of\s+(\d[\d,]*)/i),
    (headings[0] || '').match(/\((\d[\d,]*)\)/),
  ];
  for (const cm of countMatches) {
    if (cm && cm[1]) {
      const n = parseInt(cm[1].replace(/,/g, ''), 10);
      if (n > 0 && n < 1000000) {
        reportedItemCount = n;
        reportedItemCountText = cleanText(cm[0]);
        break;
      }
    }
  }

  // Generic DOM product-card enrichment (no site-specific selectors!)
  const priceTokenRe = /(?:₹|INR|Rs\.?|\$|€|£)\s*([\d,]+(?:\.\d{1,2})?)/gi;
  const discountRe = /(\d{1,2}\s*%\s*off)/i;
  const domProducts = [];
  const cardSeen = new Set();

  // Look for elements that contain both an <img>, an <a>, and a currency price string
  const candidates = document.querySelectorAll('article, li, [class*="product" i], [class*="card" i], [class*="tile" i], [data-pid], [data-product-id]');
  for (const el of candidates) {
    if (domProducts.length >= 48) break;
    const text = cleanText(el.innerText);
    if (text.length < 12 || text.length > 650) continue;
    const img = el.querySelector('img');
    const link = el.querySelector('a[href]');
    if (!img || !link) continue;
    const prices = Array.from(text.matchAll(priceTokenRe)).map((m) => ({
      raw: cleanText(m[0]),
      num: parseFloat(m[1].replace(/,/g, '')),
    })).filter((p) => Number.isFinite(p.num) && p.num > 0);
    if (!prices.length) continue;

    // Skip huge container wrappers that hold multiple cards
    if (prices.length > 5) continue;

    const href = absUrl(link.getAttribute('href'));
    const imgSrc = absUrl(img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-original'));
    if (!href || !imgSrc || cardSeen.has(href)) continue;
    cardSeen.add(href);

    // Pick title from heading, alt, or link text
    const titleEl = el.querySelector('h1, h2, h3, h4, [class*="name" i], [class*="title" i]');
    const name = cleanText(titleEl?.innerText || img.getAttribute('alt') || link.innerText || '').slice(0, 160);
    if (!name || name.length < 3) continue;

    const uniqueNums = Array.from(new Set(prices.map((p) => p.num))).sort((a, b) => a - b);
    const currentPrice = uniqueNums[0];
    const originalPrice = uniqueNums.length > 1 ? uniqueNums[uniqueNums.length - 1] : null;
    const discMatch = text.match(discountRe);
    const descEl = el.querySelector('[class*="desc" i], [class*="sub" i], [class*="category" i], p');
    const desc = cleanText(descEl?.innerText || '').slice(0, 260);
    const avail = /out of stock|sold out/i.test(text) ? 'OutOfStock' : /in stock|available/i.test(text) ? 'InStock' : '';

    domProducts.push({
      name,
      description: desc !== name ? desc : '',
      currentPrice,
      originalPrice: originalPrice && originalPrice > currentPrice ? originalPrice : null,
      currency: /₹|INR|Rs\.?/i.test(text) ? 'INR' : /\$/.test(text) ? 'USD' : /€/.test(text) ? 'EUR' : /£/.test(text) ? 'GBP' : '',
      discountText: discMatch ? cleanText(discMatch[1]) : '',
      availability: avail,
      imageUrl: imgSrc,
      productUrl: href,
    });
  }

  // Visible text paragraphs (excluding nav/script/style)
  const textBlocks = [];
  const textSeen = new Set();
  document.querySelectorAll('main p, article p, p, h1, h2, h3, li').forEach((el) => {
    if (el.closest('script, style, noscript, nav')) return;
    const t = cleanText(el.innerText);
    if (t.length < 20 || t.length > 1200) return;
    const fp = t.toLowerCase().slice(0, 80);
    if (textSeen.has(fp)) return;
    textSeen.add(fp);
    textBlocks.push(t);
  });

  // Tables
  const tables = [];
  document.querySelectorAll('table').forEach((tbl) => {
    if (tables.length >= 10) return;
    const rows = [];
    tbl.querySelectorAll('tr').forEach((tr) => {
      if (rows.length >= 20) return;
      const cells = Array.from(tr.querySelectorAll('th, td')).map((c) => cleanText(c.innerText)).filter(Boolean);
      if (cells.length) rows.push(cells);
    });
    if (rows.length) tables.push(rows);
  });

  // Visual assets (logos, hero banners, product images)
  const imgs = [];
  const imgSeen = new Set();
  document.querySelectorAll('img').forEach((img) => {
    if (imgs.length >= 50) return;
    const rawSrc = img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-original') || '';
    if (!rawSrc || rawSrc.startsWith('data:')) return;
    const src = absUrl(rawSrc);
    if (!src || !/^https?:/i.test(src) || imgSeen.has(src)) return;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    const alt = cleanText(img.getAttribute('alt') || '');
    const lower = `${src} ${alt}`.toLowerCase();
    if (/pixel|tracking|spacer|1x1|sprite|search-bar|back-icon|arrow|chevron|close-icon/.test(lower)) return;
    if (w > 0 && h > 0 && (w < 80 || h < 40)) return;
    let kind = 'content';
    if (/logo/.test(lower)) kind = 'logo';
    else if (/banner|hero/.test(lower) || (w >= 900 && h >= 250)) kind = 'banner';
    else if (w >= 180 && h >= 180 && (Math.abs(w - h) < w * 0.45 || /product|catalog|item/.test(lower))) kind = 'product';
    imgSeen.add(src);
    imgs.push({ url: src, alt, width: w, height: h, kind });
  });

  // Internal links
  const originHost = location.hostname;
  const links = [];
  const linkSeen = new Set();
  document.querySelectorAll('a[href]').forEach((a) => {
    if (links.length >= 80) return;
    const href = absUrl(a.getAttribute('href'));
    if (!href) return;
    try {
      const u = new URL(href);
      if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.hostname !== originHost) return;
      u.hash = '';
      const clean = u.href;
      if (linkSeen.has(clean)) return;
      if (/\.(pdf|zip|png|jpg|jpeg|svg|gif|webp|mp4|mp3|css|js|ico|xml|json)$/i.test(u.pathname)) return;
      if (/(login|signin|signup|register|myaccount|cart|checkout|logout|wp-admin)/i.test(u.pathname)) return;
      linkSeen.add(clean);
      links.push({ url: clean, text: cleanText(a.innerText).slice(0, 80) });
    } catch {}
  });

  // Contact info
  const emails = Array.from(new Set((fullInner.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []).filter((e) => !/sentry|wixpress|schema\.org|example\.com/i.test(e)))).slice(0, 8);
  const phones = Array.from(new Set((fullInner.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}/g) || []).filter((p) => p.replace(/\D/g, '').length >= 10))).slice(0, 6);

  return {
    title: cleanText(document.title || ''),
    finalUrl: location.href,
    canonical: absUrl(canonical),
    isBlocked,
    meta,
    headings,
    domBreadcrumbs: Array.from(new Set(domBreadcrumbs)),
    promoBanners: promoBanners.slice(0, 8),
    reportedItemCount,
    reportedItemCountText,
    jsonLd,
    domProducts,
    textBlocks: textBlocks.slice(0, 120),
    tables,
    images: imgs,
    links,
    contactInfo: { emails, phones },
    rawBodyLength: fullInner.length,
  };
}
"""


def _flatten_json_ld(nodes: list[Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for n in nodes:
        if isinstance(n, dict):
            if "@graph" in n and isinstance(n["@graph"], list):
                out.extend(_flatten_json_ld(n["@graph"]))
            else:
                out.append(n)
        elif isinstance(n, list):
            out.extend(_flatten_json_ld(n))
    return out


def _as_list(val: Any) -> list[Any]:
    if val is None:
        return []
    return val if isinstance(val, list) else [val]


def _extract_image_url(img: Any, base_url: str) -> str:
    if isinstance(img, str):
        return urljoin(base_url, img)
    if isinstance(img, dict):
        return urljoin(base_url, str(img.get("url") or img.get("contentUrl") or ""))
    if isinstance(img, list) and img:
        return _extract_image_url(img[0], base_url)
    return ""


def _parse_offer(offers: Any) -> dict[str, Any]:
    item = offers[0] if isinstance(offers, list) and offers else offers
    if not isinstance(item, dict):
        return {}
    price = item.get("price") or item.get("lowPrice")
    try:
        price_num = float(str(price).replace(",", "")) if price is not None else None
    except ValueError:
        price_num = None
    avail_raw = str(item.get("availability") or "")
    avail = avail_raw.split("/")[-1] if avail_raw else ""
    return {
        "currentPrice": price_num,
        "currency": str(item.get("priceCurrency") or ""),
        "availability": avail,
    }


def _merge_products(json_ld_nodes: list[dict[str, Any]], dom_products: list[dict[str, Any]], page_url: str) -> list[dict[str, Any]]:
    products: list[dict[str, Any]] = []
    by_url: dict[str, dict[str, Any]] = {}
    by_name: dict[str, dict[str, Any]] = {}

    def register(prod: dict[str, Any]):
        purl = (prod.get("productUrl") or "").split("#")[0]
        pname = (prod.get("name") or "").strip().lower()[:60]
        if purl and purl in by_url:
            existing = by_url[purl]
            for k, v in prod.items():
                if v not in (None, "", []) and existing.get(k) in (None, "", []):
                    existing[k] = v
            return
        if pname and pname in by_name:
            existing = by_name[pname]
            for k, v in prod.items():
                if v not in (None, "", []) and existing.get(k) in (None, "", []):
                    existing[k] = v
            return
        products.append(prod)
        if purl:
            by_url[purl] = prod
        if pname:
            by_name[pname] = prod

    # 1. Authoritative JSON-LD Products & ItemLists
    for node in json_ld_nodes:
        ntype = str(node.get("@type") or "").lower()
        if "itemlist" in ntype:
            for elem in _as_list(node.get("itemListElement")):
                if not isinstance(elem, dict):
                    continue
                item = elem.get("item") if isinstance(elem.get("item"), dict) else elem
                if not isinstance(item, dict):
                    continue
                item_type = str(item.get("@type") or "").lower()
                if "product" in item_type or item.get("offers"):
                    offer = _parse_offer(item.get("offers"))
                    brand_obj = item.get("brand")
                    brand = brand_obj.get("name", "") if isinstance(brand_obj, dict) else str(brand_obj or "")
                    register({
                        "name": str(item.get("name") or "").strip(),
                        "description": str(item.get("description") or "").strip()[:400],
                        "brand": str(brand).strip(),
                        "sku": str(item.get("sku") or "").strip(),
                        "category": str(node.get("name") or "").strip(),
                        "currentPrice": offer.get("currentPrice"),
                        "originalPrice": None,
                        "currency": offer.get("currency", ""),
                        "discountText": "",
                        "availability": offer.get("availability", ""),
                        "imageUrl": _extract_image_url(item.get("image"), page_url),
                        "productUrl": urljoin(page_url, str(item.get("url") or elem.get("url") or "")),
                        "sourceUrl": page_url,
                        "extractionSource": "json-ld",
                    })
        elif "product" in ntype:
            offer = _parse_offer(node.get("offers"))
            brand_obj = node.get("brand")
            brand = brand_obj.get("name", "") if isinstance(brand_obj, dict) else str(brand_obj or "")
            register({
                "name": str(node.get("name") or "").strip(),
                "description": str(node.get("description") or "").strip()[:400],
                "brand": str(brand).strip(),
                "sku": str(node.get("sku") or "").strip(),
                "category": str(node.get("category") or "").strip(),
                "currentPrice": offer.get("currentPrice"),
                "originalPrice": None,
                "currency": offer.get("currency", ""),
                "discountText": "",
                "availability": offer.get("availability", ""),
                "imageUrl": _extract_image_url(node.get("image"), page_url),
                "productUrl": urljoin(page_url, str(node.get("url") or page_url)),
                "sourceUrl": page_url,
                "extractionSource": "json-ld",
            })

    # 2. Enrich with DOM product-card extraction (original prices, discounts, descriptions, fallback cards)
    for dp in dom_products:
        name = str(dp.get("name") or "").strip()
        if not name:
            continue
        register({
            "name": name,
            "description": str(dp.get("description") or "").strip()[:400],
            "brand": "",
            "sku": "",
            "category": "",
            "currentPrice": dp.get("currentPrice"),
            "originalPrice": dp.get("originalPrice"),
            "currency": str(dp.get("currency") or ""),
            "discountText": str(dp.get("discountText") or ""),
            "availability": str(dp.get("availability") or ""),
            "imageUrl": str(dp.get("imageUrl") or ""),
            "productUrl": str(dp.get("productUrl") or ""),
            "sourceUrl": page_url,
            "extractionSource": "dom-card",
        })

    # Compute missing discount percentage whenever both valid prices are present
    for p in products:
        cur = p.get("currentPrice")
        orig = p.get("originalPrice")
        if cur and orig and orig > cur and not p.get("discountText"):
            pct = round(((orig - cur) / orig) * 100)
            if 1 <= pct <= 95:
                p["discountText"] = f"{pct}% off"

    return [p for p in products if p.get("name")][:48]


def _extract_breadcrumbs_and_org(json_ld_nodes: list[dict[str, Any]], dom_crumbs: list[str]) -> tuple[list[str], dict[str, Any]]:
    crumbs: list[str] = []
    org: dict[str, Any] = {}
    for node in json_ld_nodes:
        ntype = str(node.get("@type") or "").lower()
        if "breadcrumblist" in ntype and not crumbs:
            elems = sorted(_as_list(node.get("itemListElement")), key=lambda x: int(x.get("position", 0)) if isinstance(x, dict) else 0)
            for el in elems:
                if isinstance(el, dict):
                    item = el.get("item")
                    name = el.get("name") or (item.get("name") if isinstance(item, dict) else "")
                    if name:
                        crumbs.append(str(name).strip())
        elif "organization" in ntype or "localbusiness" in ntype:
            org = {
                "name": str(node.get("name") or "").strip(),
                "description": str(node.get("description") or "").strip(),
                "logo": _extract_image_url(node.get("logo"), ""),
                "url": str(node.get("url") or ""),
            }
    if not crumbs:
        crumbs = dom_crumbs[:10]
    return crumbs, org


def _sync_extract_page(
    url: str,
    timeout_ms: int = 30000,
    max_scrolls: int = 4,
    click_load_more: bool = True,
    capture_screenshot: bool = False,
    screenshot_path: Path | None = None,
) -> dict[str, Any]:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        # Prefer system Google Chrome when present, fallback to Playwright Chromium (Docker/Linux)
        try:
            browser = p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            browser = p.chromium.launch(headless=True)

        try:
            context = browser.new_context(
                viewport={"width": 1440, "height": 900},
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                locale="en-IN",
            )
            page = context.new_page()

            # Only block heavy video/audio streams; never abort scripts/stylesheets/fonts that may block domcontentloaded
            def route_filter(route):
                if route.request.resource_type in ("media",):
                    route.abort()
                else:
                    route.continue_()

            page.route("**/*", route_filter)

            last_goto_err: Exception | None = None
            resp = None
            for goto_attempt in range(2):
                try:
                    resp = page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
                    break
                except Exception as ge:
                    last_goto_err = ge
                    if goto_attempt == 0:
                        page.wait_for_timeout(1200)
                        continue
                    raise last_goto_err
            http_status = resp.status if resp else 0
            page.wait_for_timeout(3800)

            # Gently dismiss cookie/close popups without accepting unnecessary tracking
            for sel in [
                'button:has-text("Reject")',
                'button:has-text("Decline")',
                'button:has-text("Only necessary")',
                'button[aria-label*="close" i]',
                '.cookie-close',
            ]:
                try:
                    btn = page.locator(sel).first
                    if btn.is_visible(timeout=400):
                        btn.click(timeout=800)
                        page.wait_for_timeout(300)
                except Exception:
                    pass

            # Progressive scroll to trigger lazy-loaded images and product tiles
            prev_height = 0
            for step in range(max(1, min(max_scrolls, 8))):
                page.evaluate(f"window.scrollTo(0, {(step + 1) * 900})")
                page.wait_for_timeout(650)
                cur_height = page.evaluate("document.body.scrollHeight")
                if cur_height == prev_height and step >= 2:
                    break
                prev_height = cur_height

            # Optional bounded Load More click
            if click_load_more:
                try:
                    lm = page.locator('button:has-text("Load More"), button:has-text("Show More")').first
                    if lm.is_visible(timeout=600):
                        lm.click(timeout=1500)
                        page.wait_for_timeout(1500)
                except Exception:
                    pass

            # Scroll back to top for clean screenshot
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(400)

            raw = page.evaluate(_EXTRACT_JS)

            saved_shot = ""
            if capture_screenshot and screenshot_path:
                screenshot_path.parent.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(screenshot_path), full_page=False)
                saved_shot = str(screenshot_path)

            json_ld_nodes = _flatten_json_ld(raw.get("jsonLd") or [])
            products = _merge_products(json_ld_nodes, raw.get("domProducts") or [], raw.get("finalUrl") or url)
            breadcrumbs, org = _extract_breadcrumbs_and_org(json_ld_nodes, raw.get("domBreadcrumbs") or [])

            # Merge organization logo if available
            images = raw.get("images") or []
            if org.get("logo") and not any(i.get("url") == org["logo"] for i in images):
                images.insert(0, {"url": org["logo"], "alt": f"{org.get('name', 'Brand')} logo", "width": 0, "height": 0, "kind": "logo"})

            methods = ["playwright-browser", "semantic-dom"]
            if json_ld_nodes:
                methods.append("json-ld")
            if any(k.startswith("og:") for k in (raw.get("meta") or {})):
                methods.append("opengraph")
            if products:
                methods.append("product-catalogue")

            domain = urlparse(raw.get("finalUrl") or url).hostname or ""
            return {
                "httpStatus": http_status,
                "url": raw.get("finalUrl") or url,
                "canonicalUrl": raw.get("canonical") or "",
                "domain": domain,
                "title": raw.get("title") or "",
                "description": (raw.get("meta") or {}).get("description") or (raw.get("meta") or {}).get("og:description") or "",
                "siteName": (raw.get("meta") or {}).get("og:site_name") or org.get("name") or "",
                "isBlocked": bool(raw.get("isBlocked")),
                "methodsUsed": methods,
                "organization": org,
                "breadcrumbs": breadcrumbs,
                "promoBanners": raw.get("promoBanners") or [],
                "reportedItemCount": raw.get("reportedItemCount"),
                "reportedItemCountText": raw.get("reportedItemCountText") or "",
                "headings": raw.get("headings") or [],
                "products": products,
                "textBlocks": raw.get("textBlocks") or [],
                "tables": raw.get("tables") or [],
                "images": images,
                "links": raw.get("links") or [],
                "contactInfo": raw.get("contactInfo") or {"emails": [], "phones": []},
                "screenshotPath": saved_shot,
                "wordCount": len(" ".join(raw.get("textBlocks") or []).split()),
                "jsonLdTypes": [str(n.get("@type")) for n in json_ld_nodes if n.get("@type")][:12],
            }
        finally:
            browser.close()


async def extract_website_with_browser(
    url: str,
    timeout_ms: int = 30000,
    max_scrolls: int = 4,
    click_load_more: bool = True,
    capture_screenshot: bool = False,
    screenshot_name: str | None = None,
) -> dict[str, Any]:
    """Runs Playwright in an isolated subprocess worker so it works identically on
    Windows Uvicorn SelectorEventLoop and Linux containers, and frees browser RAM cleanly."""
    import subprocess
    import sys

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are allowed.")

    shot_path: Path | None = None
    if capture_screenshot:
        safe_name = re.sub(r"[^a-zA-Z0-9_-]", "_", screenshot_name or parsed.hostname or "site")[:40]
        shot_path = settings.STORAGE_PATH / "assets" / "website-shots" / f"{safe_name}.png"

    payload = json.dumps({
        "url": url,
        "timeoutMs": timeout_ms,
        "maxScrolls": max_scrolls,
        "clickLoadMore": click_load_more,
        "captureScreenshot": capture_screenshot,
        "screenshotPath": str(shot_path) if shot_path else None,
    })

    def _run_subprocess() -> dict[str, Any]:
        import os

        child_env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
        proc = subprocess.run(
            [sys.executable, str(Path(__file__).resolve()), "--worker"],
            input=payload,
            text=True,
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            env=child_env,
            timeout=max(45, int(timeout_ms / 1000) + 35),
        )
        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "Unknown Playwright worker error").strip()[-500:]
            raise RuntimeError(err)
        lines = [ln for ln in proc.stdout.splitlines() if ln.startswith("RESULT_JSON:")]
        if not lines:
            raise RuntimeError(f"Playwright worker produced no JSON output: {proc.stdout[-300:]}")
        return json.loads(lines[-1][len("RESULT_JSON:"):])

    return await asyncio.to_thread(_run_subprocess)


if __name__ == "__main__":
    import sys

    if "--worker" in sys.argv:
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
            sys.stdin.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
        except Exception:
            pass
        args = json.loads(sys.stdin.read())
        shot = Path(args["screenshotPath"]) if args.get("screenshotPath") else None
        result = _sync_extract_page(
            url=args["url"],
            timeout_ms=int(args.get("timeoutMs", 30000)),
            max_scrolls=int(args.get("maxScrolls", 4)),
            click_load_more=bool(args.get("clickLoadMore", True)),
            capture_screenshot=bool(args.get("captureScreenshot", False)),
            screenshot_path=shot,
        )
        # ensure_ascii=True guarantees safe stdout transport across Windows cp1252 and UTF-8 alike
        print("RESULT_JSON:" + json.dumps(result, ensure_ascii=True))
