/* What Plumb keeps about each kind of website finding: the bridge from "here is a problem" to
   "here is the record you would have". Keyed by rule family (the part before the dash). */
export const PLUMB_FOR: Record<string, string> = {
  RD: 'A calendar item for the Form CRS posting, completed with a note and the date, and a logged review of the page once the link is added, fingerprinted so it cannot be back-dated.',
  TE: 'An entry in the promoters and testimonials register: who, whether they are a client, any compensation, the conflicts statement and the disclosure text used, plus a logged review of the page.',
  TR: 'An entry in the ratings register with the rating date, the period it covers, who gave it and any fee paid, linked to the logged review of every page that shows it.',
  PF: 'A logged review of the performance page with the net and gross figures and periods checked, your decision and notes, kept with the exact content you reviewed.',
  GP: 'A logged review decision with your substantiation notes, kept with the exact wording you approved or changed.',
};

export function plumbFor(ruleId: string): string | null {
  return PLUMB_FOR[ruleId.split('-')[0]] ?? null;
}
