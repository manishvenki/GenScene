import * as cheerio from "cheerio";
import robotsParser from "robots-parser";
import { env } from "../config/env";
import { validatePublicUrl } from "../middleware/security";

export interface CrawledImage {
  url: string;
  alt: string;
  pageUrl: string;
}

export interface CrawledPage {
  url: string;
  canonicalUrl?: string;
  title: string;
  headings: string[];
  description: string;
  textExcerpt: string;
  wordCount: number;
  tablesCount: number;
  imagesCount: number;
  status: "ok" | "blocked" | "error";
  error?: string;
}

export interface CrawlOptions {
  maxPages?: number;
  maxDepth?: number;
  maxResponseBytes?: number;
  timeoutMs?: number;
  /** Internal test-only flag for local fixture testing. Never expose via HTTP API. */
  allowLocalForTest?: boolean;
  isCancelled?: () => boolean;
  onProgress?: (info: {
    stage: "validating" | "discovering" | "crawling" | "extracting";
    stageMessage: string;
    pagesScanned: number;
    pagesExtracted: number;
  }) => Promise<void> | void;
}

export interface CrawlResult {
  url: string;
  normalizedUrl: string;
  domain: string;
  robotsAllowed: boolean;
  robotsNote: string;
  crawlDelayMs: number;
  jsRenderedHint: boolean;
  pagesScanned: number;
  pagesExtracted: number;
  pagesFailed: number;
  duplicateBlocksRemoved: number;
  tablesExtracted: number;
  images: CrawledImage[];
  canonicalUrls: string[];
  contactInfo: { emails: string[]; phones: string[] };
  pages: CrawledPage[];
  combinedText: string;
  outdatedIndicators: string[];
  missingInfoWarnings: string[];
}

const MAX_RESPONSE_BYTES_DEFAULT = 2 * 1024 * 1024; // 2 MB cap per HTML response
const TRACKING_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "ref"];

export function normalizeCrawlUrl(rawUrl: string): string {
  const u = new URL(rawUrl);
  u.hash = "";
  for (const p of TRACKING_PARAMS) u.searchParams.delete(p);
  if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
    u.pathname = u.pathname.slice(0, -1);
  }
  return u.toString();
}

async function readBodyWithLimit(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get("content-length") || "0");
  if (contentLength > maxBytes) {
    throw new Error(`Response too large (${Math.round(contentLength / 1024)} KB exceeds ${Math.round(maxBytes / 1024)} KB limit).`);
  }
  if (!response.body) {
    return (await response.text()).slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error(`Response exceeded ${Math.round(maxBytes / 1024)} KB safety limit.`);
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  const buf = Buffer.concat(chunks);
  return buf.toString("utf-8");
}

async function safeFetch(
  targetUrl: string,
  timeoutMs: number,
  maxBytes: number,
  allowLocalForTest = false
): Promise<{ response: Response; finalUrl: string; bodyText: string }> {
  let current = targetUrl;
  for (let redirects = 0; redirects < 6; redirects++) {
    if (!allowLocalForTest) {
      await validatePublicUrl(current);
    } else {
      const u = new URL(current);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        throw new Error("Only http:// and https:// URLs are allowed.");
      }
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": env.CRAWLER_USER_AGENT,
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return { response: res, finalUrl: current, bodyText: "" };
        current = new URL(loc, current).toString();
        continue;
      }
      const bodyText = res.ok ? await readBodyWithLimit(res, maxBytes) : "";
      return { response: res, finalUrl: current, bodyText };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Too many redirects while fetching URL.");
}

async function checkRobots(origin: string, targetUrl: string, allowLocalForTest = false) {
  try {
    const robotsUrl = `${origin}/robots.txt`;
    const { response, bodyText } = await safeFetch(robotsUrl, 8000, 256 * 1024, allowLocalForTest);
    if (!response.ok || !bodyText.trim()) {
      return {
        parser: null,
        allowed: true,
        crawlDelayMs: 0,
        note: "No robots.txt found; proceeding with conservative crawl limits.",
      };
    }
    const parser = robotsParser(robotsUrl, bodyText);
    const allowed = parser.isAllowed(targetUrl, env.CRAWLER_USER_AGENT) !== false;
    const rawDelay = parser.getCrawlDelay(env.CRAWLER_USER_AGENT);
    const crawlDelayMs = rawDelay && Number.isFinite(rawDelay) ? Math.min(Math.max(0, rawDelay * 1000), 3000) : 0;
    return {
      parser,
      allowed,
      crawlDelayMs,
      note: allowed
        ? `Permitted by robots.txt${crawlDelayMs ? ` (crawl-delay: ${crawlDelayMs}ms)` : ""}.`
        : "Crawling disallowed by robots.txt.",
    };
  } catch {
    return {
      parser: null,
      allowed: true,
      crawlDelayMs: 0,
      note: "Could not retrieve robots.txt; proceeding conservatively.",
    };
  }
}

export async function crawlWebsite(
  inputUrl: string,
  maxPagesOrOpts: number | CrawlOptions = env.CRAWLER_MAX_PAGES,
  maxDepthArg = env.CRAWLER_MAX_DEPTH
): Promise<CrawlResult> {
  const opts: CrawlOptions =
    typeof maxPagesOrOpts === "number"
      ? { maxPages: maxPagesOrOpts, maxDepth: maxDepthArg }
      : maxPagesOrOpts;

  const timeoutMs = opts.timeoutMs ?? env.CRAWLER_TIMEOUT_MS;
  const maxBytes = opts.maxResponseBytes ?? MAX_RESPONSE_BYTES_DEFAULT;
  const allowLocal = Boolean(opts.allowLocalForTest);

  await opts.onProgress?.({
    stage: "validating",
    stageMessage: "Validating URL protocol, DNS resolution, and security rules...",
    pagesScanned: 0,
    pagesExtracted: 0,
  });

  const startUrl = allowLocal ? new URL(inputUrl) : await validatePublicUrl(inputUrl);
  if (startUrl.protocol !== "http:" && startUrl.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }
  const normalizedStart = normalizeCrawlUrl(startUrl.toString());
  const origin = startUrl.origin;
  const domain = startUrl.hostname;
  const cappedPages = Math.min(Math.max(1, opts.maxPages ?? env.CRAWLER_MAX_PAGES), 20);
  const cappedDepth = Math.min(Math.max(0, opts.maxDepth ?? env.CRAWLER_MAX_DEPTH), 3);

  await opts.onProgress?.({
    stage: "discovering",
    stageMessage: `Checking robots.txt and crawl policies for ${domain}...`,
    pagesScanned: 0,
    pagesExtracted: 0,
  });

  const robots = await checkRobots(origin, normalizedStart, allowLocal);
  if (!robots.allowed) {
    return {
      url: startUrl.toString(),
      normalizedUrl: normalizedStart,
      domain,
      robotsAllowed: false,
      robotsNote: robots.note,
      crawlDelayMs: robots.crawlDelayMs,
      jsRenderedHint: false,
      pagesScanned: 0,
      pagesExtracted: 0,
      pagesFailed: 0,
      duplicateBlocksRemoved: 0,
      tablesExtracted: 0,
      images: [],
      canonicalUrls: [],
      contactInfo: { emails: [], phones: [] },
      pages: [
        {
          url: normalizedStart,
          title: "",
          headings: [],
          description: "",
          textExcerpt: "",
          wordCount: 0,
          tablesCount: 0,
          imagesCount: 0,
          status: "blocked",
          error: "Blocked by robots.txt",
        },
      ],
      combinedText: "",
      outdatedIndicators: [],
      missingInfoWarnings: ["Website robots.txt disallows automated crawling of this URL."],
    };
  }

  const visited = new Set<string>();
  const queue: Array<{ url: string; depth: number }> = [{ url: normalizedStart, depth: 0 }];
  const pages: CrawledPage[] = [];
  const textSeen = new Set<string>();
  const combinedParts: string[] = [];
  const images: CrawledImage[] = [];
  const imageSeen = new Set<string>();
  const canonicalUrls: string[] = [];
  const emails = new Set<string>();
  const phones = new Set<string>();
  const outdatedIndicators: string[] = [];

  let duplicateBlocksRemoved = 0;
  let tablesExtracted = 0;
  let jsRenderedHint = false;

  while (queue.length > 0 && pages.length < cappedPages) {
    if (opts.isCancelled?.()) {
      throw new Error("Website scan cancelled by user.");
    }

    const item = queue.shift()!;
    let cleanUrl: string;
    try {
      cleanUrl = normalizeCrawlUrl(item.url);
    } catch {
      continue;
    }
    if (visited.has(cleanUrl)) continue;
    visited.add(cleanUrl);

    if (robots.parser && robots.parser.isAllowed(cleanUrl, env.CRAWLER_USER_AGENT) === false) {
      pages.push({
        url: cleanUrl,
        title: "",
        headings: [],
        description: "",
        textExcerpt: "",
        wordCount: 0,
        tablesCount: 0,
        imagesCount: 0,
        status: "blocked",
        error: "Disallowed by robots.txt",
      });
      continue;
    }

    if (pages.length > 0 && robots.crawlDelayMs > 0) {
      await new Promise((r) => setTimeout(r, robots.crawlDelayMs));
    }

    await opts.onProgress?.({
      stage: "crawling",
      stageMessage: `Crawling page ${pages.length + 1} of up to ${cappedPages}: ${cleanUrl}`,
      pagesScanned: pages.length,
      pagesExtracted: pages.filter((p) => p.status === "ok").length,
    });

    try {
      const { response, finalUrl, bodyText } = await safeFetch(cleanUrl, timeoutMs, maxBytes, allowLocal);
      if (!response.ok) {
        pages.push({
          url: cleanUrl,
          title: "",
          headings: [],
          description: "",
          textExcerpt: "",
          wordCount: 0,
          tablesCount: 0,
          imagesCount: 0,
          status: "error",
          error: `HTTP ${response.status}`,
        });
        continue;
      }

      const ctype = (response.headers.get("content-type") || "").toLowerCase();
      if (!ctype.includes("text/html") && !ctype.includes("application/xhtml")) {
        continue;
      }

      const $ = cheerio.load(bodyText);

      // Detect canonical URL
      const canonicalHref = $('link[rel="canonical"]').attr("href");
      let canonicalUrl: string | undefined;
      if (canonicalHref) {
        try {
          canonicalUrl = normalizeCrawlUrl(new URL(canonicalHref, finalUrl).toString());
          if (!canonicalUrls.includes(canonicalUrl)) canonicalUrls.push(canonicalUrl);
        } catch {
          // ignore invalid canonical
        }
      }

      // Detect public contact info before stripping footer
      const rawBodyText = $("body").text();
      const emailMatches = rawBodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      for (const em of emailMatches) {
        if (!/example\.com|sentry\.io|wixpress|schema\.org/i.test(em) && emails.size < 8) {
          emails.add(em.toLowerCase());
        }
      }
      const phoneMatches = rawBodyText.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}/g) || [];
      for (const ph of phoneMatches) {
        const cleanedPh = ph.trim();
        if (cleanedPh.replace(/\D/g, "").length >= 10 && phones.size < 6) {
          phones.add(cleanedPh);
        }
      }

      // Check outdated copyright indicators
      const copyrightMatch = rawBodyText.match(/(?:©|copyright)\s*(20\d{2})/i);
      if (copyrightMatch) {
        const yr = Number(copyrightMatch[1]);
        if (yr <= 2022) {
          const note = `Footer copyright year indicates ${yr} on ${finalUrl}`;
          if (!outdatedIndicators.includes(note)) outdatedIndicators.push(note);
        }
      }

      // Discover internal navigation links BEFORE stripping nav/header/footer
      if (item.depth < cappedDepth) {
        $("a[href]").each((_i, el) => {
          const href = $(el).attr("href");
          if (!href) return;
          try {
            const next = new URL(href, finalUrl);
            const norm = normalizeCrawlUrl(next.toString());
            if (
              (next.protocol === "http:" || next.protocol === "https:") &&
              next.hostname === domain &&
              !visited.has(norm) &&
              !/\.(pdf|zip|png|jpg|jpeg|svg|gif|webp|mp4|mp3|css|js|ico|xml|json)$/i.test(next.pathname) &&
              !/(login|signin|signup|register|admin|cart|checkout|logout|wp-admin|privacy-policy)/i.test(next.pathname)
            ) {
              queue.push({ url: norm, depth: item.depth + 1 });
            }
          } catch {
            // ignore malformed links
          }
        });
      }

      // Extract relevant content images (skip tiny icons/data URIs/tracking pixels)
      let pageImgCount = 0;
      $("img[src]").each((_i, el) => {
        if (images.length >= 20) return;
        const src = $(el).attr("src")?.trim() || "";
        const alt = ($(el).attr("alt") || "").trim();
        if (!src || src.startsWith("data:") || /icon|logo-small|pixel|tracking|avatar|badge|emoji/i.test(src)) {
          return;
        }
        try {
          const imgUrl = new URL(src, finalUrl).toString();
          if ((imgUrl.startsWith("http://") || imgUrl.startsWith("https://")) && !imageSeen.has(imgUrl)) {
            imageSeen.add(imgUrl);
            images.push({ url: imgUrl, alt, pageUrl: finalUrl });
            pageImgCount++;
          }
        } catch {
          // ignore
        }
      });

      // Detect likely SPA / JS-rendered shell
      const scriptCount = $("script").length;
      const hasSpaRoot = Boolean($("#root, #__next, #app, [data-reactroot]").length);

      // Remove boilerplate elements
      $("script, style, noscript, iframe, nav, footer, header, aside, svg, form, [role='navigation'], [role='banner'], [role='contentinfo'], .cookie, .modal").remove();

      const title =
        $("title").first().text().trim() ||
        $('meta[property="og:title"]').attr("content")?.trim() ||
        $("h1").first().text().trim() ||
        finalUrl;
      const description =
        $('meta[name="description"]').attr("content")?.trim() ||
        $('meta[property="og:description"]').attr("content")?.trim() ||
        "";

      const headings: string[] = [];
      $("h1, h2, h3").each((_i, el) => {
        const h = $(el).text().replace(/\s+/g, " ").trim();
        if (h && h.length > 2 && h.length < 180 && !headings.includes(h)) {
          headings.push(h);
        }
      });

      // Extract structured tables cleanly
      const tableTexts: string[] = [];
      let pageTablesCount = 0;
      $("table").each((_i, tbl) => {
        const rows: string[] = [];
        $(tbl)
          .find("tr")
          .slice(0, 15)
          .each((_ri, tr) => {
            const cells = $(tr)
              .find("th, td")
              .map((_ci, cell) => $(cell).text().replace(/\s+/g, " ").trim())
              .get()
              .filter(Boolean);
            if (cells.length) rows.push(cells.join(" | "));
          });
        if (rows.length) {
          pageTablesCount++;
          tablesExtracted++;
          tableTexts.push(`[Table]\n${rows.join("\n")}`);
        }
      });

      const paragraphs: string[] = [];
      $("p, li, h1, h2, h3, blockquote").each((_i, el) => {
        const t = $(el).text().replace(/\s+/g, " ").trim();
        if (t.length < 18) return;
        const fingerprint = t.toLowerCase().slice(0, 80);
        if (textSeen.has(fingerprint)) {
          duplicateBlocksRemoved++;
          return;
        }
        textSeen.add(fingerprint);
        paragraphs.push(t);
      });

      const allTextBlocks = [...paragraphs, ...tableTexts];
      const pageText = allTextBlocks.join("\n").slice(0, 14000);
      const wordCount = pageText ? pageText.split(/\s+/).length : 0;

      if (hasSpaRoot && wordCount < 80 && scriptCount >= 2) {
        jsRenderedHint = true;
      }

      pages.push({
        url: finalUrl,
        canonicalUrl,
        title,
        headings: headings.slice(0, 20),
        description,
        textExcerpt: pageText.slice(0, 2500),
        wordCount,
        tablesCount: pageTablesCount,
        imagesCount: pageImgCount,
        status: "ok",
      });

      if (pageText) {
        combinedParts.push(
          `=== SOURCE PAGE: ${title} | URL: ${finalUrl} ===\n${description ? `Meta Description: ${description}\n` : ""}${pageText}`
        );
      }
    } catch (err) {
      pages.push({
        url: cleanUrl,
        title: "",
        headings: [],
        description: "",
        textExcerpt: "",
        wordCount: 0,
        tablesCount: 0,
        imagesCount: 0,
        status: "error",
        error: err instanceof Error ? err.message : "Fetch error",
      });
    }
  }

  const okPages = pages.filter((p) => p.status === "ok");
  const failedPages = pages.filter((p) => p.status === "error");
  const missingInfoWarnings: string[] = [];

  if (okPages.length === 0) {
    missingInfoWarnings.push("No readable HTML content could be extracted from the provided URL.");
  }
  const totalWords = okPages.reduce((acc, p) => acc + p.wordCount, 0);
  if (jsRenderedHint) {
    missingInfoWarnings.push(
      "This site appears to be heavily JavaScript-rendered (minimal static HTML returned). Some client-side text may not be visible without browser rendering."
    );
  } else if (totalWords < 80 && okPages.length > 0) {
    missingInfoWarnings.push("Very little text was extracted from this website.");
  }
  if (failedPages.length > 0) {
    missingInfoWarnings.push(`${failedPages.length} discovered page(s) could not be fetched.`);
  }

  await opts.onProgress?.({
    stage: "extracting",
    stageMessage: `Extracted structured text from ${okPages.length} of ${pages.length} page(s).`,
    pagesScanned: pages.length,
    pagesExtracted: okPages.length,
  });

  return {
    url: startUrl.toString(),
    normalizedUrl: normalizedStart,
    domain,
    robotsAllowed: true,
    robotsNote: robots.note,
    crawlDelayMs: robots.crawlDelayMs,
    jsRenderedHint,
    pagesScanned: pages.length,
    pagesExtracted: okPages.length,
    pagesFailed: failedPages.length,
    duplicateBlocksRemoved,
    tablesExtracted,
    images,
    canonicalUrls,
    contactInfo: { emails: Array.from(emails), phones: Array.from(phones) },
    pages,
    combinedText: combinedParts.join("\n\n").slice(0, 52000),
    outdatedIndicators,
    missingInfoWarnings,
  };
}
