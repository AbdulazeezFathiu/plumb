/* The vendor due-diligence pack on /vendor-review: a small RIA's Regulation S-P service provider
   questionnaire, answered. Same words on the page and in the text download. Every answer must
   stay true of the running system and of the commitments in the DPA (pages/Legal.tsx). */
import { LEGAL, SUBPROCESSORS } from './legal';

export const VENDOR_REVIEWED = '6 November 2026';

export const VENDOR_SUMMARY: [string, string][] = [
  ['Vendor', `${LEGAL.entity} (plumbcompliance.com)`],
  ['Legal status', LEGAL.entityNote ?? LEGAL.entity],
  ['Address', LEGAL.address ?? 'None published yet. Correspondence by email.'],
  ['Contact', `The Meridian Intelligence · ${LEGAL.email} (a named accountable person is available on request)`],
  ['Service', 'Compliance record-keeping software for small investment advisers (software as a service)'],
  ['Customer information held', 'No client account data; may name people behind published testimonials (see section B)'],
  ['Data location', 'United States, US East (Vercel iad1 and Neon on AWS us-east-1; encrypted nightly backups in Vercel Blob, iad1)'],
  ['Breach notice to the firm', 'Within 72 hours of becoming aware, as a contractual term (DPA section 5)'],
  ['Certifications', 'None. No SOC 2 report, no ISO 27001 certificate'],
  ['Contract documents', 'Terms of Service, Privacy Policy, Data Processing Addendum (plumbcompliance.com/terms, /privacy, /dpa)'],
];

export interface VendorSection {
  id: string;
  title: string;
  items: { q: string; a: string }[];
}

const subLine = SUBPROCESSORS.map((s) => `${s.name}: ${s.role.toLowerCase()} (${s.where})`).join('; ');

export const VENDOR_SECTIONS: VendorSection[] = [
  {
    id: 'a',
    title: 'A. The vendor and the service',
    items: [
      {
        q: 'Who is the vendor?',
        a: `${LEGAL.entityNote ?? LEGAL.entity} Contact ${LEGAL.email}. There is no US office or published street address yet; this pack will be updated when there is.`,
      },
      {
        q: 'What does the service do?',
        a: 'Plumb keeps a small adviser\'s compliance records: a marketing review log, a tamper-evident evidence chain, a promoters and ratings register, a compliance calendar, a Reg S-P service provider register and an exam binder export. It flags possible issues for the CCO\'s decision. It does not give legal advice, and a person at the firm makes and records every decision.',
      },
      {
        q: 'Is the service critical to the firm\'s operations?',
        a: 'It holds compliance records, not client accounts or trading. If it were unavailable, advisory services to clients would not stop; the firm would rely on its most recent export until service returned.',
      },
    ],
  },
  {
    id: 'b',
    title: 'B. Data held',
    items: [
      {
        q: 'Does the vendor receive, store or have access to customer information (nonpublic personal information about the firm\'s clients)?',
        a: 'No client account data: there are no fields for account numbers, Social Security numbers, holdings, balances, client lists or trading data, and Plumb does not connect to custodians, CRMs or email. Some customer information can be present: the promoters register names the people behind testimonials the firm publishes (often clients, by name or initials), and marketing submitted for review may mention clients. List Plumb as a service provider in the firm\'s vendor inventory (good practice and what examiners ask to see; Reg S-P itself requires written policies and procedures for overseeing service providers); the DPA\'s commitments cover everything a user enters.',
      },
      {
        q: 'What data is stored?',
        a: 'Users\' email addresses and password hashes; the firm profile (name, CRD, website, fiscal year end, calendar settings); marketing text submitted for review (uploaded files are read for their text and the file is not kept, so the firm should keep the original advertisement as shown in its own records); review decisions and notes; promoters, ratings and vendor registers; calendar items and completion notes; and the evidence chain of record-changing events.',
      },
      {
        q: 'Where is data stored and processed?',
        a: 'In the United States, US East: application functions on Vercel (region iad1, Washington, D.C. area), the Postgres database on Neon (AWS us-east-1, Northern Virginia), and the encrypted nightly backups in a private Vercel Blob store (iad1). For firms that turn on AI processing, review text and uploaded screenshots are also sent to Anthropic in the United States (section C).',
      },
      {
        q: 'Is any data accessed from outside the United States?',
        a: 'Yes, and we would rather say so plainly. The founder, who operates Plumb, works from outside the United States and reaches the hosting and database consoles remotely over encrypted (TLS) connections. The stored data stays in the US region; it is not copied to the founder\'s devices except when a firm asks for help with its own records.',
      },
    ],
  },
  {
    id: 'c',
    title: 'C. Security controls',
    items: [
      {
        q: 'Is data encrypted?',
        a: 'In transit: HTTPS (TLS) for every page and API call, with HSTS. At rest: the database is encrypted at rest by the database provider (Neon).',
      },
      {
        q: 'How are user accounts protected?',
        a: 'Passwords are hashed with Argon2. Sessions are random tokens in httpOnly, SameSite, Secure cookies, and only a keyed hash of each token is stored, so a copy of the database does not yield working sessions. State-changing requests need a same-site header (CSRF protection). Two-step sign-in with an authenticator app (time-based one-time codes) is available to every user, with ten one-time recovery codes stored only as hashes; the firm owner can require it for everyone at the firm, and a user without it must set it up before opening the record. Turning it on or off and the firm-wide requirement are recorded in the firm\'s evidence chain. Sign-in, code attempts, signup, the public check and forms are rate limited.',
      },
      {
        q: 'Who at the vendor can access firm data?',
        a: 'Only the person who operates Plumb (the founder), and only to keep the service running or when a firm asks for help. There are no other staff or contractors with access. Anyone given access in future will be bound to confidentiality first (DPA section 4).',
      },
      {
        q: 'Can records be altered or back-dated?',
        a: 'Review decisions cannot be edited in the app once made; a change is a new version linked to the old one. Every record-changing event is appended to a per-firm hash chain (each entry carries the SHA-256 of the one before), and the exam binder export re-verifies the whole chain and prints the result. The chain shows a later edit to anyone who holds a copy of the latest fingerprint from before it, including an edit by Plumb\'s operator, who has database access; on its own it proves internal consistency. Plumb puts that copy outside Plumb: each day there are new events it emails the firm owner the latest fingerprint and event count (the owner can turn this off), and every export holds it too.',
      },
      {
        q: 'Is client data used to train AI models?',
        a: 'No. Plumb holds no client account data by design, and firm content is not used to train models. AI processing is off by default for new firms; the owner can turn it on in the firm settings, and the free website check never uses it. When it is on, the text of each new review (for an AI pre-review) and uploaded screenshots (to read their text) are sent to Anthropic\'s API. Under Anthropic\'s commercial terms it does not train on API inputs by default, and it deletes API inputs and outputs within 30 days, keeping them longer only if flagged under its usage policy (up to 2 years) or where the law requires. Plumb has no zero data retention agreement with Anthropic. Sources: privacy.claude.com articles "How long do you store my organization\'s data?" (updated 1 July 2026) and "Is my data used for model training?" (updated 18 August 2026).',
      },
      {
        q: 'Do you hold SOC 2, ISO 27001 or similar?',
        a: 'No. Plumb is a small company without a SOC 2 report or ISO 27001 certificate. Its hosting and database providers (Vercel, Neon) publish their own SOC 2 reports. The answers in this pack describe what is actually in place.',
      },
    ],
  },
  {
    id: 'd',
    title: 'D. Subprocessors',
    items: [
      {
        q: 'Which subprocessors are used?',
        a: `${subLine}. The current list, with what each one holds, is at plumbcompliance.com/dpa#subprocessors.`,
      },
      {
        q: 'Will we be told about new subprocessors?',
        a: 'Yes. Plumb emails the account owner at least 14 days before adding or replacing a subprocessor that will hold firm data. A firm that objects can cancel before the change with a prorated refund of any prepaid period (DPA section 6).',
      },
    ],
  },
  {
    id: 'e',
    title: 'E. Incidents',
    items: [
      {
        q: 'Will the vendor notify the firm of a breach, and how fast?',
        a: 'Yes. Plumb notifies the account owner by email as soon as possible and no later than 72 hours after becoming aware of unauthorized access to firm data, with what is known, and follows up as more is learned. This is a contractual term in the DPA (section 5), so it can stand as the written evidence of 72-hour notice in the firm\'s Reg S-P service provider records.',
      },
      {
        q: 'Will the vendor help with the firm\'s own notice to customers?',
        a: 'Yes. Plumb gives the firm the information it reasonably needs to assess the incident and to meet its own Regulation S-P duty to notify affected individuals.',
      },
      {
        q: 'Has the vendor had a security incident?',
        a: 'None known. No security incident affecting firm data had occurred as of the review date.',
      },
    ],
  },
  {
    id: 'f',
    title: 'F. Backups, export and leaving',
    items: [
      {
        q: 'How is data backed up?',
        a: 'Two layers. The database provider (Neon) keeps a point-in-time restore history, which on Plumb\'s current database plan covers a short window. Each night Plumb also exports the whole database, compresses it and encrypts it with AES-256-GCM, using a key kept in the application\'s secret settings and offline by the operator and never stored with the backups, and stores it in a private Vercel Blob store (US East), a different provider from the database host. Thirty daily copies are kept and older ones are deleted. A restore script decrypts a copy into an empty database and re-verifies every firm\'s evidence chain; restores are tested. The firm\'s own protection is still the full export: it can be downloaded at any time and kept in the firm\'s records, and we recommend doing so each quarter. Treat that export as the firm\'s separate duplicate copy for Rule 204-2(g): it is the firm\'s control, not Plumb\'s.',
      },
      {
        q: 'Can we get all our data out?',
        a: 'Yes, at any time and whatever the billing status: one ZIP with a printable index, CSVs of every register, the review log with the content reviewed, and the evidence chain with its verification result, in open formats readable without Plumb (DPA section 7).',
      },
      {
        q: 'Will you produce our records on request, including after we cancel?',
        a: 'Yes. On written request, including after cancellation, Plumb produces a full export within 5 business days, or within 2 business days when a regulator has asked the firm for them (DPA section 8).',
      },
      {
        q: 'What happens to our data when we leave?',
        a: 'Records stay readable and exportable for at least five years after the subscription ends, to match the usual Rule 204-2 retention period, unless the firm asks in writing for earlier deletion. Plumb then deletes them within 30 days, after confirming the firm has a final export, and confirms the deletion in writing (DPA section 9). If Plumb shuts down within that time, the continuity terms apply instead (DPA section 10), which is why the firm should keep its own exports.',
      },
    ],
  },
  {
    id: 'g',
    title: 'G. Continuity and key person',
    items: [
      {
        q: 'Does the service depend on a key person?',
        a: 'Yes. Plumb is a small company with one founder, who operates it today. The protections that do not depend on that person: the self-serve full export at any time, open export formats, and a published evidence chain method that can be checked without Plumb. Keeping a recent export in your own records closes most of the gap.',
      },
      {
        q: 'What happens if the vendor shuts down or is sold?',
        a: 'At least 90 days\' notice by email, the service kept open for reading and export throughout, a full export sent to any firm that asks, and a refund of the unused part of any prepaid yearly plan. If Plumb\'s business is transferred to another company, that company takes on the DPA and every firm is told by email first (DPA section 10).',
      },
    ],
  },
  {
    id: 'h',
    title: 'H. Contract and contact',
    items: [
      {
        q: 'What contract governs the relationship?',
        a: 'The Terms of Service and the Data Processing Addendum (plumbcompliance.com/terms and /dpa), which apply to every account. A countersigned copy is available on request.',
      },
      {
        q: 'Who do we contact about security, incidents or this questionnaire?',
        a: `The Meridian Intelligence, at ${LEGAL.email}. A named, accountable founder is identified to customers during vendor due diligence on request. Incident reports, refund requests and anything about an account are handled by a person. If your own questionnaire asks something not covered here, send it and we will fill it in.`,
      },
    ],
  },
];

export function vendorReviewText(): string {
  const out = [
    'PLUMB: VENDOR DUE-DILIGENCE PACK',
    'Regulation S-P service provider oversight, prefilled for the firm\'s vendor file',
    `Reviewed ${VENDOR_REVIEWED}. Source: https://plumbcompliance.com/vendor-review`,
    '',
    ...VENDOR_SUMMARY.map(([k, v]) => `${k}: ${v}`),
    '',
  ];
  for (const s of VENDOR_SECTIONS) {
    out.push(s.title.toUpperCase(), '');
    s.items.forEach((x) => out.push(`Q. ${x.q}`, `A. ${x.a}`, ''));
  }
  out.push(
    'For the firm\'s file: reviewed by ____________________  date ____________  next review due ____________',
    '',
    'These answers describe the service as of the review date. Plumb is a record-keeping tool, not legal advice.',
  );
  return out.join('\n');
}
