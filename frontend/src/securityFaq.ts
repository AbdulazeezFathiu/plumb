/* The vendor due-diligence questionnaire on /security. Same words on the page, in the
   download and in the page's FAQPage JSON-LD (seo.ts). */
import { SUPPORT_EMAIL as CONTACT_EMAIL } from './contact';
export const QUESTIONNAIRE: { q: string; a: string }[] = [
  {
    q: 'What does the service do?',
    a: 'Plumb is record-keeping software for small investment advisers: a marketing review log, promoters and ratings register, compliance calendar, Reg S-P vendor register, a tamper-evident evidence chain and an exam binder export. It does not give legal advice and does not make compliance decisions.',
  },
  {
    q: 'Does the service receive, store or have access to customer information (nonpublic personal information about your clients)?',
    a: 'It holds no client account data: there are no fields for account numbers, Social Security numbers, holdings, balances, client lists or trading data, and Plumb does not connect to custodians, CRMs or email. It can hold some customer information: the promoters register names the people behind testimonials the firm publishes (often clients, by name or initials), and marketing submitted for review, such as a client letter or case study, may mention clients. So list Plumb as a service provider in your vendor inventory: keeping one is good practice and is what examiners ask to see, while Reg S-P itself requires written policies and procedures for overseeing service providers. Firms should not paste other client information into review notes; Plumb does not need it.',
  },
  {
    q: 'What data does it store?',
    a: 'Account email and a password hash; firm profile (name, CRD, website, fiscal year end and the calendar inputs you choose); marketing content you submit for review (text only: uploaded files are read for their text and the file itself is not kept, so keep the original advertisement as it was shown in your own records too); review decisions and notes; promoters, ratings and vendor registers; calendar items and completion notes; the evidence chain of record-changing events.',
  },
  {
    q: 'Where is it hosted, and which subprocessors are used?',
    a: 'Everything runs in the United States, US East. Application: Vercel. Database: Postgres from Neon. Payments: Stripe (Plumb never sees or stores card numbers). Transactional email such as password resets: Resend. Optional AI processing, off by default for new firms and turned on per firm by the owner (never used by the free website check): Anthropic, for the AI pre-review of marketing text and for reading text from uploaded screenshots. Anthropic does not train on API inputs by default and deletes API inputs and outputs within 30 days, longer only if flagged under its usage policy (up to 2 years) or where the law requires; Plumb has no zero data retention agreement (Anthropic\'s policy: privacy.claude.com, "How long do you store my organization\'s data?"). Nightly encrypted database backups: Vercel Blob. Support mail: Apple iCloud Mail; call requests are also copied to the founder\'s Gmail. The full list, with what each holds, is at plumbcompliance.com/dpa#subprocessors.',
  },
  {
    q: 'Is data encrypted?',
    a: 'In transit: HTTPS (TLS) for every page and API call. At rest: the database is encrypted at rest by the database provider (Neon).',
  },
  {
    q: 'How are accounts protected?',
    a: 'Passwords are hashed with Argon2. Sessions use random tokens in httpOnly, SameSite cookies, and only a keyed hash of each token is stored, so a copy of the database does not yield working sessions. State-changing requests require a same-site header (CSRF protection). Two-step sign-in with an authenticator app (time-based codes) is available to every user, with ten one-time recovery codes stored only as hashes; a firm owner can require it for everyone at the firm, and users without it are sent to set it up before they can open the record. Turning it on or off, and the firm-wide requirement, are recorded in the firm\'s evidence chain. Sign-in, code attempts, signup and the public check are rate limited.',
  },
  {
    q: 'Who at Plumb can access firm data?',
    a: 'Access to production data is limited to the person who operates Plumb, the founder, and is used only to keep the service running or when a firm asks for help. The founder works from outside the United States and reaches the systems remotely over encrypted connections; the data stays in the US region.',
  },
  {
    q: 'How would you notify us of a security incident?',
    a: 'If we become aware of unauthorized access to a firm\'s data, we notify the firm\'s account owner by email as soon as possible and no later than 72 hours after becoming aware, with what we know at that point, and follow up as we learn more. This is a contractual term in the Data Processing Addendum (plumbcompliance.com/dpa).',
  },
  {
    q: 'Can records be altered or back-dated?',
    a: 'Review decisions cannot be edited in the app once made; a change is a new version linked to the old. Every record-changing event is appended to a per-firm hash chain (each entry carries the SHA-256 of the one before), and the exam binder export re-verifies the whole chain and prints the result. The chain shows a later edit to anyone holding a copy of the latest fingerprint from before the edit, including an edit by Plumb\'s operator, who has database access. Plumb gives the firm that copy outside Plumb in two ways: each day there are new events, it emails the firm owner the latest fingerprint and event count (owners can turn this off), and every export holds it too.',
  },
  {
    q: 'How is data backed up?',
    a: 'Each night Plumb exports the whole database, compresses it and encrypts it with AES-256-GCM using a key kept in the application\'s secret settings and offline by the operator, never stored with the backups, then stores it in a private Vercel Blob store (US East), a different provider from the database host. Thirty daily copies are kept and older ones deleted. A tested restore script decrypts a copy into an empty database and re-verifies every firm\'s evidence chain. The database provider\'s own short point-in-time restore history sits in front of that. Your own exports remain your separate copy.',
  },
  {
    q: 'Can we get our data out?',
    a: 'Yes, at any time and including after canceling: one ZIP with a printable index, CSVs of every register, the review log with the content reviewed, and the evidence chain with its verification result. Reads and exports are never blocked by billing status.',
  },
  {
    q: 'What happens to data when we leave?',
    a: 'Your records stay readable and exportable for at least five years after the subscription ends, unless you ask in writing for earlier deletion; we then delete them within 30 days, after confirming you have a final export. If Plumb shuts down in that time, you get at least 90 days\' notice and a full export instead, so keep your own exports too. Check your own retention duties under Rule 204-2 (generally five years) before asking for deletion.',
  },
  {
    q: 'Do you have SOC 2 or similar certification?',
    a: 'No. Plumb is a small company and does not have a SOC 2 report or ISO 27001 certification. We would rather say so than imply otherwise. The answers on this page describe what is actually in place.',
  },
  {
    q: 'Who do we contact?',
    a: `${CONTACT_EMAIL}. Security questions and incident reports go to the same address. Incident reports, refund requests and anything about your account are handled by a person.`,
  },
];
