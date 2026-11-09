/* What each public page says about itself to search engines and AI crawlers:
   <title>, meta description, canonical, Open Graph and JSON-LD.

   Used at build time by the prerender (scripts/prerender.mjs writes it into
   each page's <head>) and in the browser to keep document.title right on
   client-side navigation. Prices here must match the pricing API defaults. */
import { FAQ } from './components/Sections';
import { CONSULTANT_POINTS } from './consultants';
import { CONTACT_EMAIL, SUPPORT_EMAIL } from './contact';
import { GUIDES, guideBySlug } from './guides';
import { QUESTIONNAIRE } from './securityFaq';
import { SOCIAL_CHECK } from './socialCheck';
import { VENDOR_SECTIONS } from './vendorReview';

export const SITE = {
  name: 'Plumb',
  origin: 'https://plumbcompliance.com',
  tagline: 'Marketing review and exam records for small investment advisers',
  description:
    'Plumb keeps the compliance record an examiner asks for, for the one to five person SEC or state registered investment adviser where the owner is also the CCO: a Marketing Rule review log, a tamper-evident evidence chain, promoters and ratings register, compliance calendar, Reg S-P vendor register and an exam binder export.',
  monthlyUsd: 249,
  foundingUsdPerYear: 1990,
  foundingSeats: 20,
  /** Founding pricing closes to new firms after this day (must match FOUNDING_CLOSES in the backend). */
  foundingCloses: '2026-11-30',
  foundingClosesLong: '30 November 2026',
  guaranteeDays: 30,
  /** Date the facts on the public pages (prices, rules, competitors) were last checked. */
  reviewed: '2026-11-06',
};

export interface Head {
  title: string;
  description: string;
  path: string;
  ogType: 'website' | 'article';
  jsonLd: object[];
  /** Pages that should not be indexed (auth pages, reports). */
  noindex?: boolean;
  published?: string;
  updated?: string;
}

const ORG_ID = `${SITE.origin}/#organization`;
const APP_ID = `${SITE.origin}/#software`;

const organization = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: SITE.name,
  alternateName: 'Plumb Compliance',
  url: SITE.origin + '/',
  logo: `${SITE.origin}/logo.png`,
  image: `${SITE.origin}/og.png`,
  description: SITE.description,
  email: CONTACT_EMAIL,
  foundingDate: '2026-10',
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: SUPPORT_EMAIL, availableLanguage: 'en' },
};

const website = {
  '@type': 'WebSite',
  '@id': `${SITE.origin}/#website`,
  name: SITE.name,
  url: SITE.origin + '/',
  publisher: { '@id': ORG_ID },
  inLanguage: 'en-US',
};

const software = {
  '@type': 'SoftwareApplication',
  '@id': APP_ID,
  name: 'Plumb',
  url: SITE.origin + '/',
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Regulatory compliance record keeping',
  operatingSystem: 'Web browser',
  description: SITE.description,
  audience: {
    '@type': 'BusinessAudience',
    audienceType: 'SEC and state registered investment advisers with one to five staff',
  },
  featureList: [
    'Marketing review log against SEC Marketing Rule 206(4)-1, with the exact content reviewed, reviewer and timestamp',
    'Tamper-evident evidence chain (sha256 hash chain) verified on export',
    'Promoters, testimonials, endorsements and third-party ratings register',
    'Compliance calendar generated from the firm profile (Form ADV, brochure, code of ethics, 13F, Form PF, custody, IARD, IAR CE)',
    'Regulation S-P service provider (vendor) register recording the evidence each provider will give 72-hour breach notice (contract, vendor terms or attestation)',
    'Exam binder export: printable index, CSV registers, review log and chain verification in one ZIP',
    'Free public website and social post check against SEC Marketing Rule 206(4)-1, citing the rule paragraph or SEC risk alert behind each finding',
  ],
  offers: [
    {
      '@type': 'Offer',
      name: `Founding (first ${SITE.foundingSeats} firms, closes ${SITE.foundingClosesLong}, price locked while subscribed)`,
      price: String(SITE.foundingUsdPerYear),
      priceCurrency: 'USD',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: SITE.foundingUsdPerYear,
        priceCurrency: 'USD',
        unitCode: 'ANN',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'ANN' },
      },
      url: `${SITE.origin}/pricing`,
      availability: 'https://schema.org/LimitedAvailability',
      validThrough: SITE.foundingCloses,
    },
    {
      '@type': 'Offer',
      name: 'Monthly',
      price: String(SITE.monthlyUsd),
      priceCurrency: 'USD',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: SITE.monthlyUsd,
        priceCurrency: 'USD',
        unitCode: 'MON',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' },
      },
      url: `${SITE.origin}/pricing`,
      availability: 'https://schema.org/InStock',
    },
    {
      '@type': 'Offer',
      name: 'Free website check (no account)',
      price: '0',
      priceCurrency: 'USD',
      url: `${SITE.origin}/check`,
    },
  ],
  publisher: { '@id': ORG_ID },
};

const faqPage = (items: { q: string; a: string }[], path: string) => ({
  '@type': 'FAQPage',
  '@id': `${SITE.origin}${path}#faq`,
  mainEntity: items.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
});

const crumbs = (items: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: SITE.origin + path,
  })),
});

const graph = (...nodes: object[]) => [{ '@context': 'https://schema.org', '@graph': [organization, website, ...nodes] }];

export function headFor(pathname: string): Head {
  const path = pathname.replace(/\/+$/, '') || '/';

  if (path === '/') {
    return {
      title: 'Plumb · the compliance record for small investment advisers',
      description:
        'For 1 to 5 person RIAs: check website, LinkedIn and Instagram posts, client shout-outs and awards before they go out, and keep a dated record for an exam.',
      path,
      ogType: 'website',
      jsonLd: graph(software),
    };
  }
  if (path === '/pricing') {
    return {
      title: 'Pricing · Plumb: $249 a month or $1,990 a year',
      description:
        '$249 a month for any firm, or $1,990 a year for the first 20 founding firms until 30 November 2026, with the binder complete in 14 days or money back.',
      path,
      ogType: 'website',
      jsonLd: graph(software, faqPage(FAQ, '/pricing'), crumbs([['Plumb', '/'], ['Pricing', '/pricing']])),
    };
  }
  if (path === '/check') {
    return {
      title: 'Free SEC Marketing Rule website check for advisers · Plumb',
      description:
        "Check an adviser's website or social post against the SEC Marketing Rule: testimonials, ratings, performance, Form CRS link. Free, no account.",
      path,
      ogType: 'website',
      jsonLd: graph(
        {
          '@type': 'WebApplication',
          '@id': `${SITE.origin}/check#app`,
          name: 'Plumb free website check',
          url: `${SITE.origin}/check`,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web browser',
          description:
            'Reads up to eight pages of an adviser website, or a pasted social post, and reports testimonials, third-party ratings, performance figures and Form CRS links against SEC Rule 206(4)-1 (b), (c) and (d), the SEC risk alerts of 17 April 2024 and 16 December 2025, and Rule 204-5. Automated checks, not legal advice.',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          publisher: { '@id': ORG_ID },
        },
        crumbs([['Plumb', '/'], ['Free website check', '/check']]),
      ),
    };
  }
  if (path === '/security') {
    return {
      title: 'Security and data handling · Plumb: vendor due-diligence answers',
      description:
        'What Plumb stores (no client account data), where it is hosted, encryption, access, 72-hour breach notice and export. Answers for your Reg S-P vendor file.',
      path,
      ogType: 'website',
      jsonLd: graph(
        {
          '@type': 'WebPage',
          '@id': `${SITE.origin}/security#page`,
          name: 'Security and data handling',
          url: `${SITE.origin}/security`,
          about: { '@id': APP_ID },
          publisher: { '@id': ORG_ID },
          dateModified: SITE.reviewed,
        },
        faqPage(QUESTIONNAIRE, '/security'),
        crumbs([['Plumb', '/'], ['Security', '/security']]),
      ),
    };
  }
  if (path === '/product') {
    return {
      title: 'The product · Plumb: marketing review and exam records for small RIAs',
      description:
        'Everything in Plumb: marketing review log for website and social posts, promoters register, calendar, vendor register, exam binder, optional AI pre-review.',
      path,
      ogType: 'website',
      jsonLd: graph(
        software,
        crumbs([['Plumb', '/'], ['Product', '/product']]),
      ),
    };
  }
  if (path === '/demo') {
    return {
      title: 'Sample compliance record for a small RIA · Plumb',
      description:
        'The record Plumb keeps for a made-up two-person adviser: a marketing review and its fingerprint, the evidence chain, registers, calendar and binder index.',
      path,
      ogType: 'website',
      jsonLd: graph(
        {
          '@type': 'WebPage',
          '@id': `${SITE.origin}/demo#page`,
          name: 'Sample compliance record',
          url: `${SITE.origin}/demo`,
          about: { '@id': APP_ID },
          publisher: { '@id': ORG_ID },
        },
        crumbs([['Plumb', '/'], ['Sample record', '/demo']]),
      ),
    };
  }
  if (path === '/guides') {
    return {
      title: 'Compliance guides for small RIAs · Plumb',
      description:
        'Plain, dated, sourced answers for 1 to 5 person RIAs: the SEC Marketing Rule, testimonials, ratings, Form CRS, books and records, Reg S-P and deadlines.',
      path,
      ogType: 'website',
      jsonLd: graph(
        {
          '@type': 'CollectionPage',
          '@id': `${SITE.origin}/guides#page`,
          name: 'Compliance guides for small RIAs',
          url: `${SITE.origin}/guides`,
          publisher: { '@id': ORG_ID },
          hasPart: GUIDES.map((g) => ({ '@type': 'Article', headline: g.meta.title, url: `${SITE.origin}/guides/${g.meta.slug}` })),
        },
        crumbs([['Plumb', '/'], ['Guides', '/guides']]),
      ),
    };
  }
  const page = (title: string, description: string, name: string, extra: object[] = []): Head => ({
    title,
    description,
    path,
    ogType: 'website',
    jsonLd: graph(
      {
        '@type': 'WebPage',
        '@id': `${SITE.origin}${path}#page`,
        name,
        url: `${SITE.origin}${path}`,
        publisher: { '@id': ORG_ID },
        dateModified: SITE.reviewed,
      },
      ...extra,
      crumbs([['Plumb', '/'], [name, path]]),
    ),
  });
  if (path === '/consultants')
    return page(
      'For compliance consultants · a free read-only seat in each client’s record · Plumb',
      'Compliance consultants get a free read-only seat in each client firm’s Plumb record. Clients pay Plumb directly; every consultant sign-in is logged.',
      'Plumb for compliance consultants',
      [faqPage(CONSULTANT_POINTS, '/consultants')],
    );
  if (path === '/about')
    return page(
      'About Plumb · who runs it and how to reach a person',
      'Plumb is a product of The Meridian Intelligence, a small software company, for 1 to 5 person RIAs. Records and cited rules, not advice. Reach a person.',
      'About Plumb',
      [],
    );
  if (path === '/terms')
    return page(
      'Terms of Service · Plumb',
      'Plumb Terms of Service: record-keeping software, not legal advice, your CCO decides; plans, renewal, 30-day money back, refunds, export and liability.',
      'Terms of Service',
    );
  if (path === '/privacy')
    return page(
      'Privacy Policy · Plumb',
      'What Plumb collects, why, who processes it, where it is stored (US East), how long, and how to see, correct or delete it. No ad cookies, no data sales.',
      'Privacy Policy',
    );
  if (path === '/dpa')
    return page(
      'Data Processing Addendum and Reg S-P service provider terms · Plumb',
      'Plumb DPA: 72-hour breach notice, subprocessor list, full indexed export, records on request after cancellation, retention, deletion and shutdown terms.',
      'Data Processing Addendum',
    );
  if (path === '/vendor-review')
    return page(
      'Vendor due-diligence pack for your Reg S-P file · Plumb',
      'Prefilled answers to a Reg S-P vendor questionnaire for small RIAs: data held, US East hosting, encryption, access, subprocessors, 72-hour breach notice.',
      'Vendor due-diligence pack',
      [faqPage(VENDOR_SECTIONS.flatMap((x) => x.items), '/vendor-review')],
    );
  if (path === '/call')
    return page(
      'Book a 15-minute call with the founder · Plumb',
      'Ask whether Plumb fits your firm or go over your website check and vendor questions. Pick an open 15-minute slot; the invitation arrives by email.',
      'Book a call',
    );
  if (path === '/new-ria-checklist')
    return page(
      'What SEC examiners ask newly registered advisers for: a checklist · Plumb',
      'Printable checklist for 1 to 5 person SEC-registered advisers: what a first exam asks for, from compliance program and Form ADV to custody and Reg S-P.',
      'New RIA exam checklist',
    );
  if (path === SOCIAL_CHECK.path) {
    const url = SITE.origin + path;
    return {
      title: `${SOCIAL_CHECK.title} · Plumb`,
      description: SOCIAL_CHECK.description,
      path,
      ogType: 'website',
      jsonLd: graph(
        {
          '@type': 'WebPage',
          '@id': `${url}#page`,
          name: SOCIAL_CHECK.title,
          description: SOCIAL_CHECK.description,
          abstract: SOCIAL_CHECK.answer,
          url,
          inLanguage: 'en-US',
          datePublished: SOCIAL_CHECK.published,
          dateModified: SOCIAL_CHECK.updated,
          about: { '@id': APP_ID },
          publisher: { '@id': ORG_ID },
          citation: SOCIAL_CHECK.sources.map((s) => ({ '@type': 'CreativeWork', name: s.label, url: s.url })),
          isAccessibleForFree: true,
        },
        faqPage(SOCIAL_CHECK.faq, path),
        crumbs([['Plumb', '/'], ['Free check', '/check'], ['LinkedIn post check', path]]),
      ),
      published: SOCIAL_CHECK.published,
      updated: SOCIAL_CHECK.updated,
    };
  }
  const m = /^\/guides\/([^/]+)$/.exec(path);
  const g = m ? guideBySlug(m[1]) : undefined;
  if (g) {
    const url = SITE.origin + path;
    const article = {
      '@type': 'Article',
      '@id': `${url}#article`,
      headline: g.meta.title,
      description: g.meta.description,
      abstract: g.meta.answer,
      url,
      mainEntityOfPage: url,
      datePublished: g.meta.published,
      dateModified: g.meta.updated,
      inLanguage: 'en-US',
      author: { '@id': ORG_ID },
      publisher: { '@id': ORG_ID },
      citation: g.meta.sources.map((s) => ({ '@type': 'CreativeWork', name: s.label, url: s.url })),
      isAccessibleForFree: true,
    };
    const nodes: object[] = [article, crumbs([['Plumb', '/'], ['Guides', '/guides'], [g.meta.title, path]])];
    if (g.meta.faq?.length) nodes.push(faqPage(g.meta.faq, path));
    return {
      title: `${g.meta.title} · Plumb`,
      description: g.meta.description,
      path,
      ogType: 'article',
      jsonLd: graph(...nodes),
      published: g.meta.published,
      updated: g.meta.updated,
    };
  }
  // Anything else is a 404 (dist/404.html is prerendered from this).
  return {
    title: 'Page not found · Plumb',
    description: 'Nothing is recorded at this address. Plumb keeps the compliance record for one to five person investment advisers.',
    path,
    ogType: 'website',
    jsonLd: [],
    noindex: true,
  };
}

/** Every public, indexable route, in sitemap order. */
export function publicRoutes(): string[] {
  return [
    '/', '/product', '/pricing', '/check', '/security', '/vendor-review', '/demo', '/about', '/consultants', '/call', '/new-ria-checklist', SOCIAL_CHECK.path, '/guides',
    ...GUIDES.map((g) => `/guides/${g.meta.slug}`), '/terms', '/privacy', '/dpa',
  ];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The <head> tags for one page, as an HTML string. */
export function headHtml(h: Head): string {
  const url = SITE.origin + (h.path === '/' ? '/' : h.path);
  const tags = [
    `<title>${esc(h.title)}</title>`,
    `<meta name="description" content="${esc(h.description)}">`,
    h.noindex ? `<meta name="robots" content="noindex">` : `<link rel="canonical" href="${url}">`,
    `<meta property="og:site_name" content="Plumb">`,
    `<meta property="og:type" content="${h.ogType}">`,
    `<meta property="og:title" content="${esc(h.title)}">`,
    `<meta property="og:description" content="${esc(h.description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE.origin}/og.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="Plumb: the compliance record an examiner asks for, kept straight.">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(h.title)}">`,
    `<meta name="twitter:description" content="${esc(h.description)}">`,
  ];
  if (h.published) tags.push(`<meta property="article:published_time" content="${h.published}">`);
  if (h.updated) tags.push(`<meta property="article:modified_time" content="${h.updated}">`);
  for (const j of h.jsonLd) {
    // "<" escaped so content can never close the script element.
    tags.push(`<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`);
  }
  return tags.join('\n');
}
