# Google Search Console and Bing Webmaster Tools

Everything on our side is ready. The only things that need the founder are signing in to Google and Microsoft (they
are the owner's accounts) and pasting one token. About 10 minutes in total. No code change or deploy is needed for the
recommended path.

## 1. Google Search Console (DNS, recommended)

A Domain property covers `https://plumbcompliance.com`, `www`, `http` and every subdomain in one go, and is verified
with a DNS TXT record. The domain's DNS is on Vercel, so the record is one command.

1. Go to https://search.google.com/search-console and sign in with the Google account that should own the property.
2. Click the property menu (top left) > **Add property**.
3. Choose the left box, **Domain**, type `plumbcompliance.com`, click **Continue**.
4. Google shows a TXT record like `google-site-verification=AbCdEf123...`. Click **Copy**. Do not click Verify yet.
5. In a terminal logged in to Vercel (`vercel whoami` shows the team account), run, pasting the copied value:

   ```bash
   vercel dns add plumbcompliance.com '' TXT "google-site-verification=PASTE_TOKEN_HERE"
   ```

   The `''` is the apex (the other apex TXT records, SPF and `apple-domain`, have an empty name too). If the CLI
   rejects the empty name, add it in the dashboard instead: Vercel > Domains > plumbcompliance.com > DNS Records >
   Add: Name empty, Type `TXT`, Value `google-site-verification=...`.
6. Check it is published: `dig +short TXT plumbcompliance.com` lists the new value (usually within a minute).
7. Back in Search Console click **Verify**.
8. Once verified: left menu **Sitemaps** > enter `sitemap.xml` > **Submit**. (robots.txt also points to it.)
9. Optional: **URL inspection** > paste `https://plumbcompliance.com/` > **Request indexing**.

Leave the TXT record in place for as long as the property exists; Google re-checks it.

### Fallback: HTML tag (only if DNS is not an option)

The build adds `<meta name="google-site-verification" content="...">` to the home page when the env var
`GOOGLE_SITE_VERIFICATION` is set at build time (`frontend/scripts/prerender.mjs`). Choose a **URL prefix** property
for `https://plumbcompliance.com/`, pick **HTML tag**, copy only the `content` value, then:

```bash
vercel env add GOOGLE_SITE_VERIFICATION production   # paste the content value
```

and redeploy. This needs a deploy; the DNS route does not.

## 2. Bing Webmaster Tools (import, recommended)

Bing can import a verified Search Console property, so after step 1 there is no Bing token at all.

1. Go to https://www.bing.com/webmasters and sign in (a Microsoft account; signing in with Google also works).
2. On **Add your site**, choose the **Import from Google Search Console** box > **Import**, allow access, tick
   `plumbcompliance.com` and import. Sites and sitemaps come across verified.
3. Check **Sitemaps** lists `https://plumbcompliance.com/sitemap.xml`; if not, **Submit sitemap** and add it.

### Fallback: meta tag

If importing is not wanted: **Add your site manually** > `https://plumbcompliance.com/` > choose **HTML Meta Tag**,
copy only the `content` value of `<meta name="msvalidate.01" content="...">`, then:

```bash
vercel env add BING_SITE_VERIFICATION production   # paste the content value
```

redeploy, and click **Verify** in Bing. (Bing also offers a CNAME record; that works with `vercel dns add` too.)

## 3. IndexNow

Bing (and Yandex, Seznam, Naver) also take IndexNow pings, which need no account. The key file is
`frontend/public/e27e5cc09668c32f4927766f606e116b.txt`; after each production deploy run
`cd frontend && node scripts/indexnow.mjs` (see docs/DEPLOY.md, "Each deploy"). Google does not use IndexNow.
