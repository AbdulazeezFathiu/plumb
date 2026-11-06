/* What a consultant gets, worded once: the /consultants page and its FAQ JSON-LD (seo.ts) both read
   it. Keep it true to backend/app/consultants.py and Terms section 4B. */
export const CONSULTANT_POINTS: { q: string; a: string }[] = [
  {
    q: 'What does a consultant get?',
    a: "A free read-only seat in each client's Plumb record. You see everything the firm keeps in Plumb (the marketing review log with the exact content reviewed, the promoters and ratings register, the calendar, the vendor register, the policies and the annual review) and can download the exam binder and the full export. You cannot change anything.",
  },
  {
    q: 'Does the seat use one of the firm\'s seats?',
    a: "No. A firm has five seats that can record, owner included. Read-only consultant seats are separate and free, so inviting you never costs the firm a seat or any money.",
  },
  {
    q: 'Who pays?',
    a: 'The client pays Plumb directly, at the published price. You are never billed, and nothing passes through you.',
  },
  {
    q: 'Does Plumb pay consultants?',
    a: "No. Plumb pays no referral fees, commissions or any other compensation to consultants, in cash or in kind. That keeps your advice independent: you can recommend Plumb, another tool or nothing, and you have no stake in the answer.",
  },
  {
    q: 'How is the client\'s information kept confidential?',
    a: 'You see only the firms that invite you, and only while they keep you. The records stay the firm\'s data, held by Plumb under the Terms and the Data Processing Addendum, and the consultant terms (Terms section 4B) require you to keep what you see confidential and use it only for your work for that firm. Each Plumb login belongs to one firm, so use a separate email address for each client, for example a plus address.',
  },
  {
    q: 'What does the firm owner see?',
    a: "Everything you do with the record. When you join, sign in, download the binder or an export, and when your access is removed, an entry is written to the firm's evidence chain, the same tamper-evident log that holds the firm's own decisions. The owner sees it on the Team page and in the evidence chain, and it travels with the firm's exports.",
  },
  {
    q: 'Who can remove access?',
    a: "The firm owner, at any time, from the Team page, with or without an active plan. Removal signs you out at once and is itself logged. Everything already in the record stays as it was.",
  },
  {
    q: 'How does it help the annual review?',
    a: "The firm's annual review record in Plumb (the Rule 206(4)-7 checklist, the answers, the facts the record shows for the period and the CCO's signature) is an input to your own review, not a replacement for it. You start from dated evidence rather than a pile of email, and your conclusions stay yours.",
  },
];
