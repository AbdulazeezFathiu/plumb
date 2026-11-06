import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

const RULE = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1';
const BOOKS = 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2';
const RA2025 = 'https://www.sec.gov/files/exams-riskalert-mrkt-rule-2512-508.pdf';
const RA2024 = 'https://www.sec.gov/files/exams-risk-alert-marketing-observation-2024.pdf';
const RELEASE = 'https://www.sec.gov/rules/final/2020/ia-5653.pdf';
const FSP = 'https://www.fivestarprofessional.com/ref/research/WM_ResearchMethodology.pdf';

export const meta: GuideMeta = {
  slug: 'five-star-wealth-manager-award-disclosure',
  title: 'How to disclose a Five Star Wealth Manager award',
  description:
    'What Rule 206(4)-1(c) requires before you show a Five Star, Forbes or Barron\'s award: survey due diligence, date, period, provider and fees paid.',
  published: '2026-10-30',
  updated: '2026-10-30',
  answer:
    'Under SEC Marketing Rule 206(4)-1(c), you may show a Five Star Wealth Manager or similar award only if you have a reasonable basis to believe its survey was not designed to produce a predetermined result, and you disclose clearly and prominently, next to the award: the date it was given, the period it was based on, who created it, and any fee you paid to obtain or use it.',
  sources: [
    { label: 'SEC Marketing Rule, 17 CFR 275.206(4)-1(c) (eCFR)', url: RULE },
    { label: 'Books and records rule, 17 CFR 275.204-2(a)(11)(ii) and (a)(15)(ii) (eCFR)', url: BOOKS },
    { label: 'Adopting release, Investment Adviser Marketing, Release IA-5653 (Dec 2020)', url: RELEASE },
    { label: 'SEC Division of Examinations Risk Alert, 16 Dec 2025', url: RA2025 },
    { label: 'SEC Division of Examinations Risk Alert, 17 Apr 2024', url: RA2024 },
    { label: 'Five Star Professional, Wealth Manager Program Summary and Research Methodology (updated Sept 2021)', url: FSP },
  ],
  faq: [
    {
      q: 'Do I have to disclose a fee if I paid nothing to be considered?',
      a: 'Only if you paid something in connection with obtaining or using the rating. Fees for logo or reprint licenses, a magazine profile, plaques or promotional packages are paid in connection with using it, and the December 2025 risk alert lists such payments among those advisers failed to disclose.',
    },
    {
      q: 'Can I write "Five Star Wealth Manager 2019 to 2025"?',
      a: 'Only if you received the award in every year in that range. The December 2025 risk alert cites advisers whose year ranges included years they did not win. Listing each year separately avoids the problem.',
    },
    {
      q: 'Is a link to the award provider\'s page enough disclosure?',
      a: 'No. The disclosures must be clear and prominent, which the adopting release says means at least as prominent as the rating. The risk alert cites hyperlinked disclosures, small fonts and disclosures placed at the bottom of the page.',
    },
    {
      q: 'Is "as seen in Forbes" a third-party rating?',
      a: 'Not by itself. A media mention is not a rating or ranking. It is still subject to the general prohibitions, and the April 2024 risk alert cites "seen on" claims that were in fact paid advertisements.',
    },
  ],
  related: [
    'marketing-rule-checklist',
    'testimonials-endorsements-risk-alert-2025',
    'marketing-books-and-records',
  ],
};

export default function Body() {
  return (
    <>
      <p>
        A Five Star Wealth Manager award, a Forbes Best-in-State ranking or a Barron's list is a "third-party rating"
        under <a href={RULE}>Rule 206(4)-1(e)(18)</a>: a rating or ranking of an adviser by an unrelated person who
        provides ratings in the ordinary course of business. Paragraph (c) lets you advertise it only if two conditions
        are met. Both apply to every place the award appears: website, email signature, LinkedIn, press releases,
        pitchbooks and office materials handed to prospects. This guide is general information for SEC-registered
        advisers, not legal advice.
      </p>

      <h2>What does Rule 206(4)-1(c) require?</h2>
      <p>
        <strong>(c)(1) Due diligence.</strong> You must have a reasonable basis for believing that any questionnaire or
        survey used to prepare the rating "is structured to make it equally easy for a participant to provide favorable
        and unfavorable responses, and is not designed or prepared to produce any predetermined result." The adopting
        release says you can get there by obtaining representations from the provider about how the survey is designed,
        structured and administered, or from the provider's published methodology. You do not need its proprietary data.
      </p>
      <p>
        <strong>(c)(2) Disclosures.</strong> You must clearly and prominently disclose, or reasonably believe the rating
        itself discloses:
      </p>
      <ol>
        <li>the date on which the rating was given and the period of time upon which it was based (both);</li>
        <li>the identity of the third party that created and tabulated the rating; and</li>
        <li>
          if applicable, that compensation has been provided directly or indirectly by the adviser in connection with
          obtaining or using the rating.
        </li>
      </ol>
      <p>
        The <a href={RELEASE}>adopting release</a> says that to be clear and prominent the disclosure "must be at least
        as prominent as the third-party rating." In practice that means in text beside the logo, in a comparable size,
        not behind a link.
      </p>

      <h2>What did the December 2025 risk alert find about ratings?</h2>
      <p>
        The <a href={RA2025}>16 December 2025 alert</a> reported these observations about third-party ratings:
      </p>
      <ul>
        <li>
          Advisers without enough information to form a reasonable basis about the survey design, with no policies for
          the due diligence requirement and no copy of the questionnaire.
        </li>
        <li>Links to the provider's site, where neither the adviser nor the provider gave the disclosures.</li>
        <li>
          No date or period shown, and year ranges that included a year in which the adviser did not receive the award.
        </li>
        <li>Logos that did not clearly identify who created and tabulated the rating.</li>
        <li>
          Undisclosed payments for use of the provider's logo or reprints, for priority placement or upgraded exposure in
          the provider's materials, for referrals through links on the provider's site, and fees to be considered for the
          rating.
        </li>
        <li>Disclosures behind hyperlinks, in smaller type, or at the bottom of the page away from the rating.</li>
      </ul>
      <p>
        The earlier <a href={RA2024}>April 2024 alert</a> added that some advisers implied they were the sole or top
        recipient of awards given to many people, or did not say that a rating rested mainly on factors unrelated to
        the quality of advice, such as assets under management or number of clients.
      </p>

      <h2>What does Five Star Professional itself say?</h2>
      <p>
        Its published <a href={FSP}>program summary and research methodology</a> (marked "Updated September 2021")
        states that wealth managers "do not pay a fee to be included in the research process or to be named a Five Star
        Wealth Manager," that winners may elect to pay a fee for a photo and profile in the magazine section, and that
        "for additional fees" it provides tools for publicizing the award. It describes nomination by peers and firms
        or pre-qualification, a regulatory review, and ten eligibility and evaluation criteria including client
        retention, assets administered and households served. The document predates the rule's 2022 compliance date
        and frames itself against older staff guidance, so treat it as one input to your (c)(1) file, not a substitute.
        Ask the provider for the current methodology, the research period for your specific award, and a written list
        of any fees you paid, then keep them.
      </p>

      <h2>A sample disclosure to adapt</h2>
      <p>
        <em>
          Illustration only. This is not approved language from the SEC or the provider. Fill every bracket from your
          own records and have your CCO (or counsel) review it before use.
        </em>
      </p>
      <blockquote>
        <p>
          [Adviser name] received the Five Star Wealth Manager award, [market], given on [date of award]. The award
          was created and tabulated by Five Star Professional, based on research conducted from [start date] to [end
          date]. [Firm] [did not pay a fee to be considered / paid a fee of $[amount] to be considered]. [Firm paid
          $[amount] to Five Star Professional for (a profile in the published list / use of the award logo / reprints /
          promotional materials).] The award is not indicative of future performance.
        </p>
      </blockquote>
      <p>
        If you paid nothing at all, say so plainly. If the award rests largely on assets or client numbers, consider
        saying that too, to meet the general prohibition in (a)(1) on omitting material facts.
      </p>

      <h2>Forbes Best-in-State, Barron's and other rankings</h2>
      <p>
        The same four disclosures apply to every ranking. Forbes Best-in-State lists are published with SHOOK Research,
        so the creator to name is the research firm that tabulated the list, as stated in its methodology. For any
        ranking: identify the publisher and the tabulator, the publication date, and the data period; confirm in writing
        whether you paid for reprints, plaques, logo use or advertising; and keep the methodology. Do not repeat a
        ranking from a previous year as if current, and give the ranking for the right person (many awards go to an
        individual representative, not the firm).
      </p>

      <h2>What to keep on file</h2>
      <ul>
        <li>
          A copy of the questionnaire or survey, if you obtain one (<a href={BOOKS}>Rule 204-2(a)(11)(ii)</a>). The 2024
          alert found advisers who completed questionnaires and did not keep a copy.
        </li>
        <li>
          Documentation of your reasonable basis under (c)(1): methodology, provider representations, your review note
          ((a)(15)(ii)).
        </li>
        <li>The award letter showing date and period, invoices for any fees, and each advertisement showing the award.</li>
        <li>An updated Form ADV Item 5.L answer: third-party ratings yes, and whether you pay in connection with them.</li>
      </ul>
      <p>
        Plumb's promoters and ratings register records the provider, date given, period, any compensation and the disclosure text you used. You can
        run your website through the free <Link to="/check">website check</Link> to see where an award appears without
        a date, period, provider or fee statement. The wider checklist is in the{' '}
        <Link to="/guides/marketing-rule-checklist">Marketing Rule checklist</Link>. State-registered advisers should
        check their state's advertising rule; NASAA's 2026 model amendments take effect only where a state adopts them.
      </p>
    </>
  );
}
