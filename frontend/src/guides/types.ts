/* Guides: answer-first, dated, sourced pages under /guides/<slug>.
   Each guide is one module in this folder exporting `meta` (GuideMeta) and a
   default component (the body). They are registered in ./index.ts and
   prerendered to static HTML at build time (scripts/prerender.mjs). */
import type { ComponentType } from 'react';

export interface Source {
  /** e.g. "SEC Marketing Rule, 17 CFR 275.206(4)-1 (eCFR)" */
  label: string;
  url: string;
}

export interface QA {
  q: string;
  /** Plain text, no markup. Used on the page and in FAQPage JSON-LD. */
  a: string;
}

export interface GuideMeta {
  slug: string;
  /** Page <h1> and <title> (without " · Plumb"). Under ~65 chars where possible. */
  title: string;
  /** Meta description, 120-155 chars, plain text (the build fails above 155). */
  description: string;
  /** ISO date, YYYY-MM-DD */
  published: string;
  /** ISO date, YYYY-MM-DD */
  updated: string;
  /** The answer-first box at the top: 40-80 words, plain text, answers the title directly. */
  answer: string;
  /** Primary sources cited in the body, listed at the end of the page. */
  sources: Source[];
  /** 2-5 short questions and answers, rendered at the end and emitted as FAQPage JSON-LD. */
  faq?: QA[];
  /** Slugs of related guides for the "Related" list. */
  related?: string[];
  /** The one call to action under the guide: the free website check (default), the free
      new-RIA exam checklist, or the paste-a-post check (/check?mode=text). */
  cta?: 'site' | 'checklist' | 'paste';
}

export interface Guide {
  meta: GuideMeta;
  Body: ComponentType;
}
