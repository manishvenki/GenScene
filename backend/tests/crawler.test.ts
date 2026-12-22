import assert from "node:assert/strict";
import http from "node:http";
import { AddressInfo } from "node:net";
import { test } from "node:test";
import { isPrivateIp, validatePublicUrl } from "../src/middleware/security";
import { crawlWebsite, normalizeCrawlUrl } from "../src/services/crawler";

/**
 * Local illustrative Project63 multi-page website fixture strictly for automated testing.
 * Do not treat these illustrative service descriptions as verified public website claims.
 */
function startProject63FixtureServer(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const routes: Record<string, { status?: number; type?: string; body: string; headers?: Record<string, string> }> = {
    "/robots.txt": {
      type: "text/plain",
      body: "User-agent: *\nDisallow: /private-admin\nCrawl-delay: 0\n",
    },
    "/": {
      body: `<!doctype html><html><head>
        <title>Project63 — Build. Automate. Transform.</title>
        <meta name="description" content="Illustrative IT and software services organization." />
        <link rel="canonical" href="http://127.0.0.1/home" />
      </head><body>
        <nav><a href="/services">Services</a> <a href="/about">About</a> <a href="/private-admin">Admin</a> <a href="/missing">Missing</a> <a href="/spa">SPA</a></nav>
        <h1>Project63</h1>
        <p>Build. Automate. Transform. Project63 delivers custom software development, cloud infrastructure, and DevOps automation for growing businesses.</p>
        <p>Contact us at info@project63-fixture.test or call +91 44 1234 5678.</p>
        <img src="/assets/architecture-banner.png" alt="Cloud Architecture Diagram" />
        <img src="/assets/tiny-icon.png" alt="icon" />
        <footer>© 2021 Project63 Illustrative Test Fixture</footer>
      </body></html>`,
    },
    "/services": {
      body: `<!doctype html><html><head><title>Services — Project63</title></head><body>
        <h1>Technology Service Portfolio</h1>
        <p>Build. Automate. Transform. Project63 delivers custom software development, cloud infrastructure, and DevOps automation for growing businesses.</p>
        <ul>
          <li>Custom Software Development tailored to modern enterprise workflows.</li>
          <li>Cloud Infrastructure and resilient multi-region architecture planning.</li>
          <li>DevOps Automation with continuous integration and deployment pipelines.</li>
          <li>AI and Data Solutions for practical analytics and workflow automation.</li>
          <li>IT Consulting covering modernization roadmaps and system reviews.</li>
          <li>Application Support with proactive monitoring and maintenance.</li>
        </ul>
        <table>
          <tr><th>Service Area</th><th>Focus</th></tr>
          <tr><td>Custom Software</td><td>Web, APIs, modernization</td></tr>
          <tr><td>Cloud & DevOps</td><td>Automation, containers, CI/CD</td></tr>
        </table>
      </body></html>`,
    },
    "/about": {
      body: `<!doctype html><html><head><title>About — Project63</title></head><body>
        <h1>About Project63</h1>
        <p>Project63 operates as an Information Technology and Software Services organization focused on reliable delivery and maintainable engineering.</p>
        <p>Founded in 2019 according to the overview page (illustrative conflicting claim with 2021 archive notice).</p>
      </body></html>`,
    },
    "/private-admin": {
      body: `<!doctype html><html><head><title>Admin</title></head><body><h1>Restricted Admin Area</h1></body></html>`,
    },
    "/spa": {
      body: `<!doctype html><html><head><title>SPA Shell</title></head><body><div id="root"></div><script src="/a.js"></script><script src="/b.js"></script></body></html>`,
    },
    "/missing": {
      status: 404,
      body: "Not Found",
    },
    "/redirect-private": {
      status: 302,
      headers: { Location: "http://169.254.169.254/latest/meta-data/" },
      body: "",
    },
    "/huge": {
      body: "<html><body><p>" + "A".repeat(3 * 1024 * 1024) + "</p></body></html>",
    },
  };

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const spec = routes[reqPath];
      if (!spec) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found");
        return;
      }
      res.writeHead(spec.status || 200, {
        "Content-Type": spec.type || "text/html; charset=utf-8",
        ...(spec.headers || {}),
      });
      res.end(spec.body);
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

test("normalizeCrawlUrl strips hashes, trailing slashes, and tracking params", () => {
  assert.equal(
    normalizeCrawlUrl("https://example.com/about/?utm_source=test&fbclid=123#team"),
    "https://example.com/about"
  );
  assert.equal(normalizeCrawlUrl("https://example.com/#top"), "https://example.com/");
});

test("SSRF guard rejects localhost, private IPs, metadata endpoints, and bad protocols", async () => {
  assert.equal(isPrivateIp("127.0.0.1"), true);
  assert.equal(isPrivateIp("10.1.2.3"), true);
  assert.equal(isPrivateIp("172.20.0.5"), true);
  assert.equal(isPrivateIp("192.168.0.1"), true);
  assert.equal(isPrivateIp("169.254.169.254"), true);
  assert.equal(isPrivateIp("::1"), true);
  assert.equal(isPrivateIp("8.8.8.8"), false);

  await assert.rejects(() => validatePublicUrl("http://localhost:5175"));
  await assert.rejects(() => validatePublicUrl("http://127.0.0.1:5055/api/health"));
  await assert.rejects(() => validatePublicUrl("http://169.254.169.254/latest/meta-data"));
  await assert.rejects(() => validatePublicUrl("http://metadata.google.internal"));
  await assert.rejects(() => validatePublicUrl("ftp://example.com/file"));
  await assert.rejects(() => validatePublicUrl("not-a-url"));
});

test("Project63 multi-page fixture crawl extracts content, tables, contacts, deduplicates, and respects robots.txt", async () => {
  const fixture = await startProject63FixtureServer();
  try {
    const result = await crawlWebsite(fixture.baseUrl, {
      maxPages: 10,
      maxDepth: 2,
      allowLocalForTest: true,
    });

    assert.equal(result.robotsAllowed, true);
    assert.ok(result.pagesExtracted >= 3, `Expected >=3 extracted pages, got ${result.pagesExtracted}`);
    assert.ok(result.combinedText.includes("Project63"));
    assert.ok(result.combinedText.includes("Custom Software Development"));
    assert.ok(result.duplicateBlocksRemoved >= 1, "Expected duplicate paragraph to be removed");
    assert.ok(result.tablesExtracted >= 1, "Expected HTML table extraction");
    assert.ok(result.contactInfo.emails.includes("info@project63-fixture.test"));
    assert.ok(result.images.some((img) => img.url.includes("architecture-banner.png")));
    assert.ok(!result.images.some((img) => img.url.includes("tiny-icon.png")), "Tiny icon should be skipped");
    assert.ok(result.outdatedIndicators.some((i) => i.includes("2021")), "Outdated copyright indicator expected");
    assert.equal(result.jsRenderedHint, true, "SPA shell page should trigger jsRenderedHint");

    const blockedPage = result.pages.find((p) => p.url.includes("/private-admin"));
    assert.ok(!blockedPage || blockedPage.status === "blocked", "robots.txt disallowed page must not be crawled");

    const missingPage = result.pages.find((p) => p.url.includes("/missing"));
    assert.equal(missingPage?.status, "error", "HTTP 404 page should be recorded as error");
  } finally {
    await fixture.close();
  }
});

test("Crawler blocks oversized responses and honors size safety limit", async () => {
  const fixture = await startProject63FixtureServer();
  try {
    const result = await crawlWebsite(`${fixture.baseUrl}/huge`, {
      maxPages: 1,
      maxDepth: 0,
      maxResponseBytes: 512 * 1024,
      allowLocalForTest: true,
    });
    assert.equal(result.pagesExtracted, 0);
    assert.equal(result.pages[0].status, "error");
    assert.match(result.pages[0].error || "", /too large|exceeded/i);
  } finally {
    await fixture.close();
  }
});

test("Crawler blocks redirect to cloud metadata endpoint when SSRF guard is active", async () => {
  const fixture = await startProject63FixtureServer();
  try {
    // Public mode (allowLocalForTest=false) rejects loopback URL immediately before any fetch
    await assert.rejects(() => crawlWebsite(`${fixture.baseUrl}/redirect-private`, { maxPages: 1, maxDepth: 0 }));
  } finally {
    await fixture.close();
  }
});
