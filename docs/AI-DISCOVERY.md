# AI Discovery: how Plumb gets found and cited by AI answer engines

Last reviewed: 30 Oct 2026

Scope: plumbcompliance.com public marketing site (React + Vite SPA on Vercel, with build-time prerendering of public routes). This note records what the crawlers actually do, what we allow, what the evidence says gets cited, and what the owner has to do outside the codebase. Every claim links to a source in the Sources section by number, for example [S1].

## 1. Crawler reference

"Respects robots.txt" is what the operator documents. "Executes JS" is from operator docs or the Vercel/MERJ measurement [S16]; where nothing is published we assume no and rely on prerendered HTML.

| Token (robots.txt) | Operator | Purpose | Respects robots.txt | Executes JS |
|---|---|---|---|---|
| GPTBot | OpenAI | Model training [S1] | Yes [S1] | No [S16] |
| OAI-SearchBot | OpenAI | ChatGPT search index; opted-out sites "will not be shown in ChatGPT search answers" [S1] | Yes [S1] | No [S16] |
| ChatGPT-User | OpenAI | User-triggered fetch in ChatGPT and GPTs [S1] | "robots.txt rules may not apply" [S1] | No [S16] |
| ClaudeBot | Anthropic | Model training [S2] | Yes, plus Crawl-delay [S2] | No [S16] |
| Claude-SearchBot | Anthropic | Search index for Claude answers [S2] | Yes [S2] | Not documented; assume no |
| Claude-User | Anthropic | User-triggered fetch when a person asks Claude [S2] | Yes per Anthropic [S2] | Not documented; assume no |
| PerplexityBot | Perplexity | Search index; "not used to crawl content for AI foundation models" [S3] | Yes per Perplexity [S3]; Cloudflare reported undeclared evasive crawling in Aug 2025 [S4] | Not documented; assume no |
| Perplexity-User | Perplexity | User-triggered fetch [S3] | "Generally ignores robots.txt" [S3] | Not documented; assume no |
| Google-Extended | Google | Robots token only, no crawler. Controls use of Googlebot-crawled content for Gemini training and Vertex grounding; "does not impact a site's inclusion in Google Search" [S5][S17] | n/a (it is the control) | n/a |
| Googlebot | Google | Search index, including AI Overviews and AI Mode, which have no separate crawler or requirements [S6][S7] | Yes [S5] | Yes, headless Chromium via a render queue [S8] |
| Bingbot | Microsoft | Bing index; feeds Copilot and Bing AI answers (cited in Bing's AI Performance report) [S9]. ChatGPT search also draws on third-party providers including Bing [S10] | Yes [S17] | Not verified here; prerender anyway |
| Applebot | Apple | Spotlight, Siri, Safari search; may train Apple models [S11][S17] | Yes [S11] | Yes, "may render the content of your website within a browser" [S11][S16] |
| Applebot-Extended | Apple | Robots token only: "does not crawl webpages"; opts content out of foundation model training [S11] | n/a | n/a |
| CCBot | Common Crawl | Open crawl corpus widely used for AI training and research [S12][S17] | Yes [S12] | Not documented; assume no |
| meta-externalagent | Meta | Training AI models and indexing [S13] | Yes [S13] | No [S16] |
| Amazonbot | Amazon | Improve products; "may be used to train Amazon AI models" [S14] | Yes [S14] | Not documented; assume no |
| DuckAssistBot | DuckDuckGo | Real-time fetch for cited AI answers; "not used in any way to train AI models" [S15] | Yes, takes effect after 72 hours [S15] | Not documented; assume no |

Related tokens worth knowing (not required in our robots.txt because we allow everything by default): OAI-AdsBot, meta-externalfetcher (may bypass robots.txt), Amzn-SearchBot, Amzn-User, meta-webindexer, MistralAI-User [S1][S13][S14][S17].

Takeaway: of the AI crawlers that were measured, only Googlebot (and therefore Gemini and AI Overviews) and Applebot render JavaScript. GPTBot and ClaudeBot download JS files but "neither ran a single line" [S16]. A client-rendered SPA is effectively blank to ChatGPT, Claude and Meta. Build-time prerendering of every public route is the single most important item in this plan. Google itself says pre-rendering "is still a great idea because... not all bots can run JavaScript" [S8].

## 2. Our policy: allow everything public

Decision: allow every crawler above on all public routes, including training crawlers. Disallow `/app/`, `/api/`, `/choose-plan` and `/r/` (individual firms' check reports, which are shareable links but not ours to have cached by AI systems) only. `/check` (the free check) is a public page and stays crawlable. Auth pages (`/login`, `/signup`) are crawlable but `noindex` via the SPA shell.

Why we do not block training bots:

- Being in training data is how a model "knows" a category's vendors without searching. For a new 1 to 5 person RIA compliance tool with no brand recognition, absence from training corpora means absence from unprompted answers. Blocking has real cost and no benefit; we have nothing behind the paywall on public pages.
- Training and search are controlled by separate tokens (GPTBot vs OAI-SearchBot, ClaudeBot vs Claude-SearchBot, Google-Extended vs Googlebot) [S1][S2][S5]. Large publishers block training to protect licensable content. Our public pages are marketing; we want them reused.
- CCBot data feeds many third-party models [S12][S17]; blocking it removes us from models we cannot otherwise reach.

How to write robots.txt correctly (RFC 9309) [S18]:

- A crawler obeys only the most specific group that matches its token, and ignores `User-agent: *` if a named group exists. If we add `User-agent: GPTBot` / `Allow: /`, GPTBot would then ignore our `/app/` and `/api/` disallows. Either use a single `User-agent: *` group, or repeat both Disallow lines in every named group.
- Token matching is case-insensitive [S18], so `meta-externalagent` and `Meta-ExternalAgent` are equivalent.
- Listing named bots is optional when allowing all. If we list them for explicitness, use exactly: `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Perplexity-User`, `Google-Extended`, `Googlebot`, `Bingbot`, `Applebot`, `Applebot-Extended`, `CCBot`, `meta-externalagent`, `Amazonbot`, `DuckAssistBot`, each with `Allow: /`, `Disallow: /app/`, `Disallow: /api/`.
- Add `Sitemap: https://plumbcompliance.com/sitemap.xml`.
- robots.txt does not protect `/app/`. Auth does. User-triggered fetchers (ChatGPT-User, Perplexity-User) may ignore it [S1][S3].

## 3. llms.txt

What it is: a Markdown file at `/llms.txt` proposed by Jeremy Howard (llmstxt.org, Sept 2024). Required: an H1 with the site name. Recommended: a blockquote summary, then H2 sections of Markdown link lists, with an "Optional" section for skippable links. The spec also suggests serving clean `.md` versions of pages [S19]. `llms-full.txt` is a community convention (full content in one file); it is not part of the llmstxt.org spec [S19].

Honest adoption status:

- Google: John Mueller, June 2025: "no AI system currently uses llms.txt" [S20]. Google's July 2026 guide on generative AI search says to ignore llms.txt and Markdown files because "Google Search itself doesn't use them" and doing so "will neither harm nor help" [S7]. The AI features page says no "AI text files" are needed [S6].
- Log evidence: Ahrefs (137K domains, May 2026) found 28% publish llms.txt and 97% of those files got zero requests; AI retrieval bots were about 1.1% of fetches, and coding agents such as Claude-Code fetched it more than any AI search tool [S21].
- No OpenAI, Anthropic or Perplexity crawler documentation lists llms.txt as an input [S1][S2][S3].
- Chrome Lighthouse added an llms.txt audit under "Agentic Browsing" in 2026; it only flags server errors and marks 404 as not applicable [S22].

Why we ship it anyway: it costs one build step, cannot hurt rankings [S7], and is read by coding agents and IDE assistants [S21], which is how some advisers' tech staff or consultants will evaluate us. Rules for ours: plain facts only (what Plumb is, who it is for, pricing with an "as of" date, links to guides), no marketing claims we would not put on the page, and keep it in sync with the prerendered HTML because the HTML is what actually gets read.

## 4. Structured data

| Type | Google rich result status | Why we still ship it |
|---|---|---|
| Organization | No required properties; recommended `name`, `url`, `logo`, `sameAs`, contact info. Influences the logo shown in Search and knowledge panel [S23] | Entity disambiguation; `sameAs` links to LinkedIn, G2 etc. help systems tie mentions to us |
| SoftwareApplication + Offer | Rich result requires `name`, `offers.price` (with `priceCurrency` for paid apps), and either `aggregateRating` or `review` [S24]. Without real reviews we are not eligible | Machine-readable price and category. Never invent ratings; add `aggregateRating` only from a real review source |
| FAQPage | Restricted to authoritative government and health sites since Aug 2023 [S25]; then deprecated for all, no longer shown from 7 May 2026 [S26][S27] | Google says structured data is not needed for AI features [S6][S7], but Microsoft recommends schema and Q&A blocks for Copilot answers [S28]. Keep it only where visible Q&A exists on the page |
| Article | Standard Article markup (headline, `datePublished`, `dateModified`, author) [S29] | Dates are the freshness signal for guides |

Rule from Google: structured data must match the visible text on the page [S6].

## 5. What actually gets cited

Research:

- GEO (Aggarwal et al., KDD 2024): on a 10K-query benchmark, adding citations to sources, quotations and statistics were among the strongest methods, improving visibility in generative engine responses by up to 40%; effectiveness varies by domain [S30].
- Ahrefs, 17M citations (July 2025): AI assistants cite content about 25.7% fresher than organic Google results; ChatGPT favours the newest pages, AI Overviews the oldest [S31].
- Cross-engine citation studies (2025) show each engine favours different sources: Wikipedia heavily in ChatGPT, YouTube and Reddit in Perplexity and AI Overviews; Bing Copilot cites younger domains more often than AI Overviews does [S32]. Third-party presence matters, not only our own site.
- Microsoft (Oct 2025): clear headings, Q&A pairs that can be "lifted word for word", lists and tables, schema, freshness, and do not "hide important answers in tabs or expandable menus" because AI systems may not render them [S28].
- Google: "no additional requirements" and no special optimisation for AI Overviews and AI Mode; normal SEO, indexable, snippet-eligible pages [S6][S7].

Practical rules for every public page and guide:

1. Answer first: the first paragraph answers the H1 question in two or three sentences.
2. Specific facts: rule citations (for example the exact SEC rule number), dollar amounts, deadlines, counts. Link the primary source (sec.gov, state regulator, NASAA).
3. Dated: visible "Published" and "Updated" dates that match `datePublished` / `dateModified`.
4. Headings phrased as the questions advisers ask.
5. Comparison pages (Plumb vs spreadsheets, vs larger compliance suites) with tables. Fair and accurate, or they will not be trusted.
6. Content in server HTML, not in tabs, accordions or client-only components [S16][S28].
7. One canonical URL per page, in the sitemap, fast to load.
8. Indexed in both Google and Bing: ChatGPT search draws on Bing among other providers [S10], and Copilot cites from Bing [S9].

## 6. Owner to-do (outside the codebase)

- [ ] Google Search Console: verify `plumbcompliance.com` (DNS), submit `/sitemap.xml`, inspect `/`, `/pricing`, `/check` and one guide with URL Inspection to confirm the rendered HTML has content.
- [ ] Bing Webmaster Tools: verify (can import from Search Console), submit sitemap. Check the AI Performance report monthly for Copilot citations and grounding queries [S9].
- [ ] IndexNow (optional): supported by Bing, Naver, Seznam, Yandex, Yep [S33]. Worth adding a post-deploy ping once guides publish often.
- [ ] Vercel Firewall: confirm AI Bots Managed Ruleset is Allow or Log for both "AI Crawlers" and "AI Assistants", not Deny (default is Allow) [S34]. If Bot Protection is on, verified bots are excluded automatically [S35], but check that no custom rule blocks these user agents.
- [ ] Monitoring: filter Vercel logs (or Observability bot verification data [S35]) monthly for GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, Googlebot, Bingbot, Applebot, CCBot, meta-externalagent, Amazonbot, DuckAssistBot. User-triggered agents (ChatGPT-User, Claude-User, Perplexity-User) hitting a page means someone asked an AI about it.
- [ ] Get listed where models read: G2 and Capterra profiles (also the honest source for any future `aggregateRating`), XY Planning Network vendor directory, Kitces AdvisorTech map submission, and genuine, disclosed answers on r/CFP and r/financialplanning only where Plumb actually answers the question.
- [ ] Quarterly: re-verify pricing, rule references and dates across pages, JSON-LD `offers`, llms.txt and llms-full.txt; bump `dateModified` only when content really changed. Re-review this doc.

## 7. How this is implemented in the repo

- **Prerendering.** `npm run build` (frontend/) runs `tsc`, the client `vite build`, a second `vite build --ssr src/entry-server.tsx`, then `scripts/prerender.mjs`. The script renders every public route with `react-dom/server` and `StaticRouter` into the built shell and writes `dist/index.html`, `dist/pricing/index.html`, `dist/check/index.html`, `dist/security/index.html`, `dist/demo/index.html`, `dist/guides/index.html` and `dist/guides/<slug>/index.html`. Each page's `<head>` also gets `modulepreload` links for its own code chunk (read from the Vite manifest), and `spa.html` carries a small inline script that does the same for the client-only route requested. It fails the build if a page renders fewer than 120 words or no `<h1>`.
- **Hydration.** `#root` carries `data-prerendered="<path>"`. `src/main.tsx` first loads the page's own chunk (every route is code-split with `lazyRoute()` in `src/lazyRoute.tsx`), then hydrates when the stamp matches the current path and there is no query string; otherwise it renders fresh (app routes, `/check?url=...`). The prerender awaits `preloadAll()` so server rendering never hits a Suspense fallback.
- **SPA shell.** The untouched shell is saved as `dist/spa.html` with `noindex`, and `vercel.json` (web service) serves it for every path that is not a file: `/app/*`, `/login`, `/r/:id` and so on. `/`, `/pricing`, `/check`, `/security`, `/demo`, `/guides` and `/guides/:slug` are rewritten explicitly to their `index.html`; an unknown guide slug gets `404.html` with a real 404 status.
- **Head tags.** `src/seo.ts` is the single source for each public page's `<title>`, description, canonical, Open Graph/Twitter tags and JSON-LD (`Organization`, `WebSite`, `SoftwareApplication` with three `Offer`s, `FAQPage` where visible Q&A exists, `Article` + `BreadcrumbList` on guides, `CollectionPage` on /guides). Prices live in `SITE` there; keep them in step with the pricing API defaults in `components/Sections.tsx`.
- **Generated files.** `sitemap.xml` (lastmod from each guide's `updated`), `llms.txt` and `llms-full.txt` (llms.txt plus every guide as Markdown) are written by the prerender from the same data. `public/robots.txt` is static, a single `*` group as section 2 explains. `public/og.png` (1200x630) and `public/logo.png` are static.
- **Guides.** One TSX module per guide in `src/guides/` exporting `meta` (title, description, dates, answer-first summary, sources, FAQ, related) and a body component. `src/guides/index.ts` picks them up with `import.meta.glob`; adding a file adds the page, the sitemap entry and the llms entries.
- **Verify locally.** `cd frontend && npm run build`, then `grep -c "Short answer" dist/guides/*/index.html`, `grep -o "<h1>[^<]*" dist/pricing/index.html`, `head dist/llms.txt`. For hydration, serve `dist/` with the vercel.json rules and run `node scripts/check-prerender.mjs http://localhost:4173` (fails on console or hydration errors).

## Sources

- [S1] OpenAI, Overview of OpenAI crawlers: https://developers.openai.com/api/docs/bots (formerly https://platform.openai.com/docs/bots)
- [S2] Anthropic, Does Anthropic crawl data from the web, and how can site owners block the crawler?: https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
- [S3] Perplexity, Perplexity Crawlers: https://docs.perplexity.ai/guides/bots
- [S4] Cloudflare, Perplexity is using stealth, undeclared crawlers to evade website no-crawl directives (Aug 2025): https://blog.cloudflare.com/perplexity-is-using-stealth-undeclared-crawlers-to-evade-website-no-crawl-directives/
- [S5] Google, Google's common crawlers (Google-Extended): https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers
- [S6] Google, AI features and your website (updated 2025-12-10): https://developers.google.com/search/docs/appearance/ai-features
- [S7] Google, Optimizing your website for generative AI features on Google Search (updated 2026-07-10): https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- [S8] Google, Understand JavaScript SEO basics: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
- [S9] Bing, Introducing AI Performance in Bing Webmaster Tools Public Preview (Feb 2026): https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/ ; follow-up (June 2026): https://blogs.bing.com/search/June-2026/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare
- [S10] OpenAI Help, ChatGPT search (third-party search providers including Bing; page returned 403 to automated fetch, summary via search index): https://help.openai.com/en/articles/9237897-chatgpt-search ; secondary analysis: https://docs.peec.ai/research/chatgpt-search-result-providers
- [S11] Apple, About Applebot: https://support.apple.com/en-us/119829
- [S12] Common Crawl, CCBot: https://commoncrawl.org/ccbot
- [S13] Meta, Meta Web Crawlers: https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
- [S14] Amazon, Amazonbot: https://developer.amazon.com/amazonbot
- [S15] DuckDuckGo, DuckAssistBot: https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot
- [S16] Vercel and MERJ, The rise of the AI crawler (Dec 2024): https://vercel.com/blog/the-rise-of-the-ai-crawler
- [S17] Vercel, Bot Management, verified bots directory with categories: https://vercel.com/docs/bot-management
- [S18] IETF, RFC 9309 Robots Exclusion Protocol: https://www.rfc-editor.org/rfc/rfc9309
- [S19] llms.txt proposal: https://llmstxt.org/
- [S20] Search Engine Roundtable, Google: No AI System Currently Uses LLMs.txt (June 2025): https://seroundtable.com/google-ai-llms-txt-39607.html
- [S21] Ahrefs, We Analyzed 137K Sites: 97% of llms.txt Files Never Get Read (2026): https://ahrefs.com/blog/llmstxt-study/
- [S22] Chrome for Developers, Lighthouse llms.txt audit: https://developer.chrome.com/docs/lighthouse/agentic-browsing/llms-txt
- [S23] Google, Organization structured data: https://developers.google.com/search/docs/appearance/structured-data/organization
- [S24] Google, Software app (SoftwareApplication) structured data: https://developers.google.com/search/docs/appearance/structured-data/software-app
- [S25] Google Search Central Blog, Changes to HowTo and FAQ rich results (Aug 2023): https://developers.google.com/search/blog/2023/08/howto-faq-changes
- [S26] Google, FAQ (FAQPage) structured data (deprecation notice): https://developers.google.com/search/docs/appearance/structured-data/faqpage
- [S27] Search Engine Land, Google to no longer support FAQ rich results (2026): https://searchengineland.com/google-to-no-longer-support-faq-rich-results-476957
- [S28] Microsoft Advertising, Optimizing your content for inclusion in AI search answers (Oct 2025): https://about.ads.microsoft.com/en/blog/post/october-2025/optimizing-your-content-for-inclusion-in-ai-search-answers
- [S29] Google, Article structured data: https://developers.google.com/search/docs/appearance/structured-data/article ; schema.org types: https://schema.org/Organization , https://schema.org/SoftwareApplication , https://schema.org/FAQPage , https://schema.org/Article
- [S30] Aggarwal et al., GEO: Generative Engine Optimization (KDD 2024): https://arxiv.org/abs/2311.09735
- [S31] Ahrefs, AI Assistants Prefer to Cite "Fresher" Content (17 Million Citations Analyzed) (July 2025): https://ahrefs.com/blog/do-ai-assistants-prefer-to-cite-fresh-content/
- [S32] SE Ranking, ChatGPT vs Perplexity vs Google vs Bing comparison research (2025): https://seranking.com/blog/chatgpt-vs-perplexity-vs-google-vs-bing-comparison-research/
- [S33] IndexNow: https://www.indexnow.org/
- [S34] Vercel, WAF Managed Rulesets (AI Bots Managed Ruleset): https://vercel.com/docs/vercel-firewall/vercel-waf/managed-rulesets
- [S35] Vercel, Bot Management (bot protection excludes verified bots): https://vercel.com/docs/bot-management
