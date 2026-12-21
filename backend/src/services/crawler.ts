import * as cheerio from "cheerio";
import robotsParser from "robots-parser";
import { env } from "../config/env";
import { validatePublicUrl } from "../middleware/security";

export interface CrawledPage {
  url: string;
  title: string;
  headings: string[];
  description: string;
  textExcerpt: string;
  wordCount: number;
  status: "ok" | "blocked" | "error";
  error?: string;
}

export interface CrawlResult {
  url: string;
  domain: string;
  robotsAllowed: boolean;
  robotsNote: string;
  pagesScanned: number;
  pagesExtracted: number;
  pages: CrawledPage[];
  combinedText: string;
  missingInfoWarnings: string[];
}

async function safeFetch(targetUrl: string, timeoutMs: number): Promise<{ response: Response; finalUrl: string }> {
  let current = targetUrl;
  for (let redirects = 0; redirects < 5; redirects++) {
    await validatePublicUrl(current);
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
        if (!loc) return { response: res, finalUrl: current };
        current = new URL(loc, current).toString();
        continue;
      }
      return { response: res, finalUrl: current };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Too many redirects while fetching URL.");
}

async function checkRobots(origin: string, targetUrl: string) {
  try {
    const robotsUrl = `${origin}/robots.txt`;
    const { response } = await safeFetch(robotsUrl, 8000);
    if (!response.ok) {
      return { parser: null, allowed: true, note: "No robots.txt found; proceeding with conservative crawl limits." };
    }
    const text = await response.text();
    const parser = robotsParser(robotsUrl, text);
    const allowed = parser.isAllowed(targetUrl, env.CRAWLER_USER_AGENT) !== false;
    return {
      parser,
      allowed,
      note: allowed ? "Permitted by robots.txt." : "Crawling disallowed by robots.txt.",
    };
  } catch {
    return { parser: null, allowed: true, note: "Could not retrieve robots.txt; proceeding conservatively." };
  }
}

export async function crawlWebsite(
  inputUrl: string,
  maxPages = env.CRAWLER_MAX_PAGES,
  maxDepth = env.CRAWLER_MAX_DEPTH
): Promise<CrawlResult> {
  const startUrl = await validatePublicUrl(inputUrl);
  const origin = startUrl.origin;
  const domain = startUrl.hostname;
  const cappedPages = Math.min(Math.max(1, maxPages), 15);
  const cappedDepth = Math.min(Math.max(0, maxDepth), 3);

  const robots = await checkRobots(origin, startUrl.toString());
  if (!robots.allowed) {
    return {
      url: startUrl.toString(),
      domain,
      robotsAllowed: false,
      robotsNote: robots.note,
      pagesScanned: 0,
      pagesExtracted: 0,
      pages: [
        {
          url: startUrl.toString(),
          title: "",
          headings: [],
          description: "",
          textExcerpt: "",
          wordCount: 0,
          status: "blocked",
          error: "Blocked by robots.txt",
        },
      ],
      combinedText: "",
      missingInfoWarnings: ["Website robots.txt disallows automated crawling of this URL."],
    };
  }

  const visited = new Set<string>();
  const queue: Array<{ url: string; depth: number }> = [{ url: startUrl.toString(), depth: 0 }];
  const pages: CrawledPage[] = [];
  const textSeen = new Set<string>();
  const combinedParts: string[] = [];

  while (queue.length > 0 && pages.length < cappedPages) {
    const item = queue.shift()!;
    const cleanUrl = item.url.split("#")[0];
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
        status: "blocked",
        error: "Disallowed by robots.txt",
      });
      continue;
    }

    try {
      const { response, finalUrl } = await safeFetch(cleanUrl, env.CRAWLER_TIMEOUT_MS);
      if (!response.ok) {
        pages.push({
          url: cleanUrl,
          title: "",
          headings: [],
          description: "",
          textExcerpt: "",
          wordCount: 0,
          status: "error",
          error: `HTTP ${response.status}`,
        });
        continue;
      }
      const ctype = (response.headers.get("content-type") || "").toLowerCase();
      if (!ctype.includes("text/html") && !ctype.includes("application/xhtml")) {
        continue;
      }

      const html = await response.text();
      const $ = cheerio.load(html);

      // Remove duplicated navigation, footer, scripts, styles, cookie banners
      $("script, style, noscript, iframe, nav, footer, header, aside, svg, form, [role='navigation'], [role='banner'], [role='contentinfo'], .cookie, .modal").remove();

      const title = $("title").first().text().trim() || $("h1").first().text().trim() || finalUrl;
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

      const paragraphs: string[] = [];
      $("p, li, h1, h2, h3").each((_i, el) => {
        const t = $(el).text().replace(/\s+/g, " ").trim();
        if (t.length < 25) return;
        const fingerprint = t.toLowerCase().slice(0, 80);
        if (textSeen.has(fingerprint)) return;
        textSeen.add(fingerprint);
        paragraphs.push(t);
      });

      const pageText = paragraphs.join("\n").slice(0, 12000);
      const wordCount = pageText ? pageText.split(/\s+/).length : 0;

      pages.push({
        url: finalUrl,
        title,
        headings: headings.slice(0, 20),
        description,
        textExcerpt: pageText.slice(0, 2500),
        wordCount,
        status: "ok",
      });

      if (pageText) {
        combinedParts.push(`=== PAGE: ${title} (${finalUrl}) ===\n${description ? `Meta: ${description}\n` : ""}${pageText}`);
      }

      if (item.depth < cappedDepth) {
        $("a[href]").each((_i, el) => {
          const href = $(el).attr("href");
          if (!href) return;
          try {
            const next = new URL(href, finalUrl);
            if (
              (next.protocol === "http:" || next.protocol === "https:") &&
              next.hostname === domain &&
              !visited.has(next.toString().split("#")[0]) &&
              !/\.(pdf|zip|png|jpg|jpeg|svg|gif|mp4|mp3|css|js)$/i.test(next.pathname) &&
              !/(login|signin|signup|register|admin|cart|checkout|logout)/i.test(next.pathname)
            ) {
              queue.push({ url: next.toString().split("#")[0], depth: item.depth + 1 });
            }
          } catch {
            // ignore malformed links
          }
        });
      }
    } catch (err) {
      pages.push({
        url: cleanUrl,
        title: "",
        headings: [],
        description: "",
        textExcerpt: "",
        wordCount: 0,
        status: "error",
        error: err instanceof Error ? err.message : "Fetch error",
      });
    }
  }

  const okPages = pages.filter((p) => p.status === "ok");
  const missingInfoWarnings: string[] = [];
  if (okPages.length === 0) {
    missingInfoWarnings.push("No readable HTML content could be extracted from the provided URL.");
  }
  const totalWords = okPages.reduce((acc, p) => acc + p.wordCount, 0);
  if (totalWords < 120) {
    missingInfoWarnings.push("Very little text was extracted (the site may be heavily client-side rendered).");
  }

  return {
    url: startUrl.toString(),
    domain,
    robotsAllowed: true,
    robotsNote: robots.note,
    pagesScanned: pages.length,
    pagesExtracted: okPages.length,
    pages,
    combinedText: combinedParts.join("\n\n").slice(0, 50000),
    missingInfoWarnings,
  };
}
