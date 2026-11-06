import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'marketing-books-and-records',
  title: 'Books and records for marketing: what a 1-person RIA must keep',
  description:
    'Rule 204-2 marketing records for a solo adviser: copies of each advertisement, testimonial and rating files, performance backup, and the five-year clock.',
  published: '2026-10-30',
  updated: '2026-11-06',
  answer:
    'Keep a copy of every advertisement you disseminate (Rule 204-2(a)(11)), the testimonial, endorsement and rating files in (a)(15), and everything needed to recreate any performance you show (a)(16). Keep them for five years from the end of the fiscal year in which you last used the material, the first two years in an appropriate office. Electronic storage is fine if it meets Rule 204-2(g).',
  sources: [
    {
      label: 'Rule 204-2, books and records, 17 CFR 275.204-2 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
    {
      label: 'Marketing Rule, 17 CFR 275.206(4)-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-1',
    },
    {
      label: 'Investment Adviser Marketing, adopting release IA-5653 (Dec 2020)',
      url: 'https://www.sec.gov/rules/final/2020/ia-5653.pdf',
    },
    {
      label: 'Marketing Compliance FAQ, SEC Division of Investment Management',
      url: 'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/marketing-compliance-frequently-asked-questions',
    },
  ],
  faq: [
    {
      q: 'Do I have to keep every LinkedIn post?',
      a: 'Keep every post that is an advertisement under the Marketing Rule, which for a firm page or an adviser promoting advisory services will be most of them. Rule 204-2(a)(11) requires a copy of each advertisement you disseminate, directly or indirectly. Save the post as it appeared, with the date.',
    },
    {
      q: 'When does the five-year clock start for my website?',
      a: 'For advertisements and performance backup, Rule 204-2(e)(3) counts five years from the end of the fiscal year in which you last disseminated the material. A homepage that stays live for years starts its clock only when that version comes down.',
    },
    {
      q: 'Can I keep everything in cloud storage?',
      a: 'Yes, if you meet Rule 204-2(g): records indexed for easy retrieval, a separate duplicate copy, procedures that protect them from loss, alteration or destruction, access limited to authorized people, and the ability to give examiners a true copy promptly.',
    },
  ],
  related: ['marketing-rule-checklist', 'testimonials-endorsements-risk-alert-2025', 'form-crs-website'],
};

export default function Body() {
  return (
    <>
      <p>
        The marketing records live in{' '}
        <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2">Rule 204-2</a>,
        which the SEC amended alongside the Marketing Rule in December 2020. Five paragraphs of 204-2(a) matter for a
        solo adviser: (a)(11) copies of advertisements, (a)(15) testimonial, endorsement and rating files, (a)(16)
        performance backup, (a)(7) written communications about performance, and (a)(19) the intended audience
        for hypothetical performance. The retention periods are in
        paragraph (e) and the rules for electronic storage are in paragraph (g). The text below follows the
        current eCFR wording.
      </p>

      <h2>What exactly does each paragraph require?</h2>
      <table>
        <thead>
          <tr>
            <th>Paragraph</th>
            <th>What to keep</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>(a)(11)(i)(A)</td>
            <td>
              A copy of each advertisement, as defined in the Marketing Rule, that you disseminate "directly or
              indirectly". For an oral advertisement you may instead keep the written or recorded materials used
              with it. For a compensated oral testimonial or endorsement you may instead keep a record of the
              disclosures given to the client or investor.
            </td>
          </tr>
          <tr>
            <td>(a)(11)(i)(B) and (C)</td>
            <td>
              Any notice, circular, newspaper article, investment letter, bulletin or other communication sent to
              ten or more people (other than your own associated persons). If it recommends a specific security
              without giving reasons, a memo of the reasons.
            </td>
          </tr>
          <tr>
            <td>(a)(11)(ii)</td>
            <td>
              A copy of any questionnaire or survey used to prepare a third-party rating in your advertising, if
              you obtain one.
            </td>
          </tr>
          <tr>
            <td>(a)(15)(i)</td>
            <td>
              If the disclosures are not in the advertisement itself, a record of the testimonial and endorsement
              disclosures you gave under Rule 206(4)-1(b)(1)(ii) and (iii).
            </td>
          </tr>
          <tr>
            <td>(a)(15)(ii)</td>
            <td>
              Documentation of your reasonable basis for believing a testimonial or endorsement complies with the
              Marketing Rule, and that a third-party rating meets the due diligence conditions in Rule
              206(4)-1(c)(1).
            </td>
          </tr>
          <tr>
            <td>(a)(15)(iii)</td>
            <td>
              Names of your partners, officers, directors or employees (and certain affiliated persons) whose
              testimonials or endorsements rely on the affiliated-person exemption in Rule 206(4)-1(b)(4)(ii).
            </td>
          </tr>
          <tr>
            <td>(a)(16)</td>
            <td>
              All accounts, books, internal working papers and other records "necessary to form the basis for or
              demonstrate the calculation" of any performance you show to anyone outside the firm, including
              information provided or offered under Rule 206(4)-1(d)(6). Account statements plus calculation
              worksheets satisfy this for managed accounts.
            </td>
          </tr>
          <tr>
            <td>(a)(7)(iv)</td>
            <td>
              Written communications sent or received about predecessor performance or the performance of managed
              accounts, portfolios or recommendations.
            </td>
          </tr>
          <tr>
            <td>(a)(19)</td>
            <td>A record of who the "intended audience" is for any hypothetical performance.</td>
          </tr>
        </tbody>
      </table>
      <p>
        Written promoter agreements are required by the Marketing Rule itself (Rule 206(4)-1(b)(2)(ii)) unless
        the promoter is unpaid or paid $1,000 or less over the preceding 12 months ((b)(4)(i)), or is one of your own
        partners, officers, directors or employees or another affiliate covered by (b)(4)(ii). Rule 204-2 does not have a separate marketing paragraph for them, but (a)(10)
        already requires "all written agreements" relating to the advisory business, so keep the signed agreement
        and every amendment. The risk alert on{' '}
        <Link to="/guides/testimonials-endorsements-risk-alert-2025">testimonials and endorsements</Link> shows
        what examiners ask to see.
      </p>

      <h2>How long, and where?</h2>
      <p>
        Rule 204-2(e)(3)(i): advertisements under (a)(11) and performance records under (a)(16) must be kept "in an
        easily accessible place for a period of not less than five years, the first two years in an appropriate
        office of the investment adviser, from the end of the fiscal year during which the investment adviser last
        published or otherwise disseminated" the communication. Most other records, including (a)(7) and (a)(15),
        fall under (e)(1): five years from the end of the fiscal year of the last entry on the record, the first
        two in an appropriate office.
      </p>
      <p>
        Worked example, with a December fiscal year end. A website version goes live in March 2024 and is replaced
        in August 2026. The last dissemination was in fiscal 2026, so the copy must be kept until at least 31
        December 2031. A performance figure you keep showing for years keeps pushing its backup's clock forward.
      </p>

      <h2>Is electronic storage enough?</h2>
      <p>
        Yes, under Rule 204-2(g), provided you: arrange and index records so any one can be found and retrieved;
        promptly give examiners a legible, true and complete copy, a printout, and the means to view and print;
        keep a separate duplicate copy for the full retention period; and maintain procedures that safeguard the
        records from loss, alteration or destruction and limit access to authorized people. A shared drive with
        no backup and no index usually fails the duplicate and retrieval conditions.
      </p>

      <h2>What should a one-person firm actually save?</h2>
      <h3>A website change</h3>
      <ul>
        <li>A full-page PDF or image of each changed page, with the date it went live and the date it came down.</li>
        <li>For any testimonial, rating or performance on the page, the matching (a)(15) or (a)(16) file.</li>
        <li>A short note of your review: who approved it and when.</li>
      </ul>
      <h3>A LinkedIn post</h3>
      <ul>
        <li>A screenshot or export of the post as published, with the date and the account it went out from.</li>
        <li>
          If you reshare or comment on someone else's praise of you, a copy of that too. The adopting release
          treats third-party content you adopt or are entangled with as your own advertisement.
        </li>
      </ul>
      <h3>A newsletter</h3>
      <ul>
        <li>The final sent version (the email platform's archive copy is fine if you can export it).</li>
        <li>
          A description of the mailing list and its source, which the proviso to Rule 204-2(a)(7) asks for when a
          communication goes to persons named on a list. You do not need every recipient's name if it went to more
          than ten people.
        </li>
        <li>Any performance figures it quotes, with their (a)(16) backup.</li>
      </ul>
      <p>
        The point of all this is that an examiner can see what a client saw on a given date and why you thought it
        was compliant. Plumb's review log stores each item with a sha256 hash and timestamp so a later edit is
        visible, and the <Link to="/guides/marketing-rule-checklist">Marketing Rule checklist</Link> covers what to
        check before you publish.
      </p>
      <p>
        This is general information about the federal rule, not legal advice. State-registered advisers keep
        records under their state's rules, many of which follow the NASAA model recordkeeping rule, and the details
        can differ.
      </p>
    </>
  );
}
