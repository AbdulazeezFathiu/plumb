import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

const RULE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1';
const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
const RA2025 = 'https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf';
const RELEASE = 'https://www.sec.gov/rules/final/2020/ia-5653.pdf';
const FR = 'https://www.govinfo.gov/content/pkg/FR-2021-03-05/pdf/2020-28868.pdf';
const FAQ =
  'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions';

export const meta: GuideMeta = {
  slug: 'testimonials-endorsements-risk-alert-2025',
  title: 'Testimonials and endorsements: the SEC December 2025 risk alert',
  description:
    'What SEC examiners found on testimonials and endorsements in the 16 Dec 2025 risk alert, what Rule 206(4)-1(b) requires, and what to keep on file.',
  published: '2026-10-30',
  updated: '2026-10-30',
  answer:
    'The 16 December 2025 risk alert found the most common failure was missing disclosures at the time a testimonial or endorsement was shown. Examiners also saw hyperlinked or small-print disclosures, imported reviews without client status, gift cards for reviews, vague referral fee terms, missing written agreements, payments split to stay under $1,000, paid ineligible promoters and undisclosed affiliations.',
  sources: [
    { label: 'SEC Division of Examinations Risk Alert, 16 Dec 2025', url: RA2025 },
    { label: 'SEC Marketing Rule, 17 CFR 275.206(4)-1(b) and (e) (eCFR)', url: RULE },
    { label: 'Books and records rule, 17 CFR 275.204-2(a)(11) and (a)(15) (eCFR)', url: BOOKS },
    { label: 'Adopting release, Investment Adviser Marketing, Release IA-5653 (Dec 2020)', url: RELEASE },
    { label: 'Federal Register version of IA-5653 (86 FR 13024, 5 Mar 2021)', url: FR },
    { label: 'SEC Marketing Compliance FAQ (last updated 15 Jan 2026)', url: FAQ },
  ],
  faq: [
    {
      q: 'Do unpaid testimonials need disclosures?',
      a: 'Yes. The (b)(1) disclosures apply to every testimonial and endorsement in an advertisement, paid or not. The no-compensation and de minimis exemption in (b)(4)(i) only removes the written agreement requirement and the disqualification check.',
    },
    {
      q: 'What counts as de minimis compensation?',
      a: 'A total of $1,000 or less, cash or the equivalent value in non-cash compensation, paid to a person for testimonials or endorsements during the preceding 12 months. The risk alert notes that several payments under $1,000 that add up to more do not qualify.',
    },
    {
      q: 'Are Google reviews on my website testimonials?',
      a: 'They can be. If you embed, quote or curate reviews, you adopt them and they become your advertisement, so each needs the (b)(1) disclosures. The risk alert cites advisers who imported third-party reviews without stating whether the reviewers were clients.',
    },
    {
      q: 'Is a refer-a-friend gift card an endorsement?',
      a: 'A client who refers someone in exchange for compensation is giving a testimonial under the rule, and the risk alert cites refer-a-friend programmes where advisers did not recognise this. The (b)(1) disclosures and reasonable basis requirement still apply even at de minimis amounts.',
    },
  ],
  related: [
    'marketing-rule-checklist',
    'five-star-wealth-manager-award-disclosure',
    'marketing-books-and-records',
  ],
};

export default function Body() {
  return (
    <>
      <p>
        On 16 December 2025 the SEC Division of Examinations published{' '}
        <a href={RA2025}>"Additional Observations Regarding Advisers' Compliance with the Advisers Act Marketing Rule"</a>.
        It covers only paragraph (b) (testimonials and endorsements) and paragraph (c) (third-party ratings) of{' '}
        <a href={RULE}>Rule 206(4)-1</a>; the general prohibitions were the subject of an April 2024 alert. Like all
        staff statements, it has no legal force, but it shows what examiners look for. Below is what it actually says
        about testimonials and endorsements, then the rule itself. For ratings, see{' '}
        <Link to="/guides/five-star-wealth-manager-award-disclosure">how to disclose an award</Link>.
      </p>

      <h2>What did examiners find?</h2>
      <p>
        <strong>Missing disclosures, most of all.</strong> The alert says "the most common observed reason" a
        testimonial or endorsement was non-compliant was that it did not provide the disclosures at the time it was
        disseminated. These were often on advisers' websites, including "d/b/a" websites run under supervised persons'
        trade names.
      </p>
      <p>
        <strong>Arrangements not recognised as endorsements.</strong> Staff saw lead-generation firms, social media
        influencers, adviser referral networks and client refer-a-friend programmes paying de minimis amounts, in some
        cases without the adviser recognising that the arrangement created a testimonial or endorsement. Some advisers
        had not updated their written policies; others updated them but did not implement them.
      </p>
      <p>
        <strong>Disclosures not clear and prominent.</strong> Examples: missing client or non-client status,
        compensation or conflicts statements; disclosures behind a hyperlink instead of within the testimonial; and
        disclosures in smaller or lighter font than the testimonial.
      </p>
      <p>
        <strong>Imported reviews and gift cards.</strong> Advisers pulled client testimonials or former client
        endorsements from third-party websites onto their own sites without disclosing that they came from current or
        former clients. Others gave clients gift cards to write reviews on third-party sites, without a basis to believe
        the reviewers made the disclosures required for paid testimonials.
      </p>
      <p>
        <strong>Vague compensation terms.</strong> Some advisers gave generic statements, for example that influencers
        were paid for referrals, without the material terms. The alert points to the adopting release: state a specific
        cash amount, or the percentage of fees and time period, and the value of non-cash compensation where readily
        ascertainable.
      </p>
      <p>
        <strong>Undisclosed conflicts.</strong> For example, promoters with financial interests in the adviser, or who
        were principals of firms with sub-advisory or other significant arrangements with it.
      </p>
      <p>
        <strong>Oversight failures.</strong> Advisers could not show a reasonable basis for believing the testimonial
        complied; had no written agreement with promoters paid above the de minimis threshold, or agreements that did
        not fully describe scope and compensation; and claimed de minimis status because each payment was under $1,000
        when the 12-month total exceeded it.
      </p>
      <p>
        <strong>Ineligible persons and affiliates.</strong> Advisers paid promoters disqualified by disciplinary history
        with state securities regulators. Affiliated promoters relied on the (b)(4)(ii) exemption, but the affiliation
        was disclosed only when the prospect was introduced, not when the testimonial was disseminated.
      </p>

      <h2>What does Rule 206(4)-1(b) require?</h2>
      <h3>(b)(1) Disclosures</h3>
      <p>
        At the time of dissemination, you (or, under your reasonable belief, the promoter) must disclose{' '}
        <em>clearly and prominently</em>: (A) that the statement is from a current client or investor (testimonial)
        or from someone else (endorsement); (B) that cash or non-cash compensation was provided, if applicable; and
        (C) a brief statement of any material conflicts. You must also disclose (ii) the material terms of any
        compensation arrangement and (iii) a description of material conflicts. The adopting release says clear and
        prominent means "at least as prominent as the testimonial or endorsement," included within it, and that a
        hyperlink is not consistent with the standard.
      </p>
      <h3>(b)(2) Oversight and written agreement</h3>
      <p>
        You need (i) a reasonable basis for believing the testimonial or endorsement complies with the rule, and (ii) a
        written agreement describing the scope of activities and the terms of compensation. Under (b)(4)(i), unpaid or
        de minimis testimonials are exempt from (b)(2)(ii) and (b)(3) only. De minimis means $1,000 or less in total,
        cash or equivalent non-cash value, during the preceding 12 months (<a href={RULE}>(e)(2)</a>).
      </p>
      <h3>(b)(3) Disqualification</h3>
      <p>
        You may not compensate a promoter you know, or with reasonable care should know, is an "ineligible person" when
        the testimonial is disseminated. (e)(4) covers disqualifying events in the prior ten years, including state and
        self-regulatory orders. A <a href={FAQ}>15 January 2026 staff FAQ</a> gives no-action relief where the only
        problem is a self-regulatory organisation order that did not bar or suspend the person, the person is complying
        with it, and each advertisement for ten years discloses the order with a copy or link.
      </p>

      <h2>When do online reviews become your testimonials?</h2>
      <p>
        The adopting release applies "adoption and entanglement" (<a href={FR}>86 FR 13028 and 13029</a>). Letting anyone post on
        your page, without editing, does not by itself make comments yours. But if you take affirmative steps to
        involve yourself in preparing comments, endorse them, or delete negative ones or prioritise positive ones, they
        are attributed to you. Editing only under a neutral, documented policy (profanity, spam, unlawful content) does
        not. A widget that shows your five-star reviews on your website is a selection by you, so treat each review as
        a testimonial or endorsement and disclose client status, compensation and conflicts next to it.
      </p>

      <h2>What to keep on file</h2>
      <ul>
        <li>
          A copy of every advertisement containing a testimonial or endorsement (<a href={BOOKS}>Rule 204-2(a)(11)</a>),
          including web pages and social posts as shown.
        </li>
        <li>
          For each promoter: identity, client status, what was paid and when, a running 12-month total, the written
          agreement if over $1,000, and your disqualification check with its date.
        </li>
        <li>
          The (b)(1)(ii) and (iii) disclosures if they were not in the ad itself, and documentation of your reasonable
          basis ((a)(15)(i) and (ii)).
        </li>
        <li>For affiliated promoters relying on (b)(4)(ii), a record of their names and status ((a)(15)(iii)).</li>
        <li>Your review site and comment moderation policy, and evidence you follow it.</li>
      </ul>
      <p>
        Plumb's promoters register records client status, compensation over the last 12 months, the agreement date, conflicts and the disclosure text for each promoter. To see whether your
        website shows testimonials without the disclosures, run the free <Link to="/check">website check</Link>, and
        work through the full <Link to="/guides/marketing-rule-checklist">Marketing Rule checklist</Link>. Retention
        rules are in <Link to="/guides/marketing-books-and-records">marketing books and records</Link>. This is general
        information for SEC-registered advisers, not legal advice; state-registered advisers should check their state's
        rules.
      </p>
    </>
  );
}
