import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'ria-code-of-ethics-small-firm',
  title: 'RIA code of ethics for a one or two person firm (Rule 204A-1)',
  description:
    'Rule 204A-1 for a one or two person RIA: required contents, access persons, holdings and transaction report deadlines, the sole access person rule.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'Every SEC-registered adviser needs a written code of ethics, even with one person. It must set a standard of conduct, require compliance with securities laws, holdings reports within 10 days of becoming an access person and annually, quarterly transaction reports within 30 days, pre-approval of IPOs and limited offerings, prompt reporting of violations, and written acknowledgments. A sole access person does not report to themself or pre-approve their own trades, but must keep records of all holdings and transactions.',
  sources: [
    {
      label: 'Rule 204A-1, investment adviser codes of ethics, 17 CFR 275.204A-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1',
    },
    {
      label: 'Rule 204-2(a)(12), (a)(13) and (e)(1), code of ethics records, 17 CFR 275.204-2 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
    {
      label: 'Investment Adviser Codes of Ethics, Release IA-2256 (July 2004), SEC',
      url: 'https://www.sec.gov/rules/final/ia-2256.htm',
    },
    {
      label: 'Form ADV Part 2A, Item 11 (code of ethics and personal trading), SEC',
      url: 'https://www.sec.gov/about/forms/formadv-part2.pdf',
    },
    {
      label: 'Rule 206(4)-7, compliance procedures and practices, 17 CFR 275.206(4)-7 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7',
    },
    {
      label: 'Rule 16a-1(a)(2), beneficial ownership, 17 CFR 240.16a-1 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-240/section-240.16a-1',
    },
  ],
  faq: [
    {
      q: 'I am the only person at the firm. Do I still need a written code of ethics?',
      a: 'Yes. Rule 204A-1(a) applies to every adviser registered or required to be registered with the SEC. The one-access-person relief in 204A-1(d) only removes reporting to yourself and approving your own IPO and limited offering purchases, and only if you keep records of all holdings and transactions you would otherwise report.',
    },
    {
      q: 'Can broker statements replace quarterly transaction reports?',
      a: 'Yes, if they hold the same information and you receive them no later than 30 days after quarter end. Rule 204A-1(b)(3)(iii) lets the code skip a transaction report that would duplicate confirmations or statements you hold in your records. Holdings reports are still required.',
    },
    {
      q: 'Do mutual funds and Treasuries have to be reported?',
      a: 'Generally no. Reportable security excludes direct US government obligations, money market fund shares, bank CDs and similar instruments, and shares of open-end funds other than reportable funds, meaning funds you advise or funds whose adviser or principal underwriter controls, is controlled by or is under common control with you.',
    },
    {
      q: "With two people, who reviews the chief compliance officer's own reports?",
      a: 'The rule requires reports to go to the chief compliance officer or other persons designated in the code, and the adviser must review them. With two access persons, the usual approach is to name the other person to review the chief compliance officer reports and pre-approvals, so nobody approves their own.',
    },
  ],
  related: ['new-ria-compliance-calendar', 'ria-books-and-records-retention', 'first-sec-exam-new-ria', 'form-adv-annual-amendment-deadline'],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204A-1">Rule 204A-1</a> applies
        to every investment adviser "registered or required to be registered" with the SEC. The SEC adopted it in{' '}
        <a href="https://www.sec.gov/rules/final/ia-2256.htm">Release IA-2256</a> in 2004, and it has no size exception
        for adopting a code. What it does have is a narrow relief for a firm with one access person. This page is
        general information, not legal advice; state-registered advisers follow their state's rules.
      </p>

      <h2>What must an RIA code of ethics contain?</h2>
      <p>Rule 204A-1(a) sets five minimum contents:</p>
      <ol>
        <li>
          A standard of business conduct for supervised persons that reflects the fiduciary obligations of the firm and
          its people.
        </li>
        <li>A requirement that supervised persons comply with applicable federal securities laws.</li>
        <li>Personal holdings and transaction reporting by access persons, and review of those reports by the firm.</li>
        <li>
          Prompt reporting of violations to the chief compliance officer (or to others you designate, if the chief
          compliance officer also receives all reports).
        </li>
        <li>
          Giving each supervised person a copy of the code and any amendments, and getting a written acknowledgment of
          receipt from each.
        </li>
      </ol>
      <p>
        On top of that, 204A-1(c) requires access persons to get the firm's approval before acquiring beneficial
        ownership in any security in an initial public offering or a limited offering (an offering exempt under section
        4(a)(2) or 4(a)(5) of the Securities Act, or Rule 504 or 506).
      </p>

      <h2>Who is an access person?</h2>
      <p>
        Under 204A-1(e)(1), an access person is a supervised person who has access to nonpublic information about
        clients' purchases or sales of securities, or about the holdings of any reportable fund, or who is involved in
        making securities recommendations to clients or has access to nonpublic recommendations. If providing investment
        advice is your primary business, all directors, officers and partners are presumed to be access persons. In a one
        or two person advisory firm, that is normally everyone, including a part-time operations partner who can see
        client trades.
      </p>

      <h2>What reports are due, and when?</h2>
      <table>
        <thead>
          <tr>
            <th>Report</th>
            <th>Deadline</th>
            <th>Information current as of</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Initial holdings</td>
            <td>No later than 10 days after becoming an access person</td>
            <td>No more than 45 days before becoming an access person</td>
          </tr>
          <tr>
            <td>Annual holdings</td>
            <td>At least once each 12-month period, on a date you select</td>
            <td>No more than 45 days before the report is submitted</td>
          </tr>
          <tr>
            <td>Quarterly transactions</td>
            <td>No later than 30 days after each calendar quarter end</td>
            <td>Covers all transactions in the quarter</td>
          </tr>
        </tbody>
      </table>
      <p>
        Holdings reports list each reportable security (title and type, ticker or CUSIP, shares, principal amount), every
        broker, dealer or bank account holding securities for the access person's benefit, and the submission date.
        Transaction reports add the date, nature, price and broker of each trade. With a calendar year, transaction
        reports for 2027 are due 30 January, 30 April, 30 July and 30 October; 30 January and 30 October 2027 fall on a
        Saturday, so collect them during the week before.
      </p>

      <h2>What is exempt from reporting?</h2>
      <ul>
        <li>
          <strong>No influence or control.</strong> No report is required for securities held in accounts over which the
          access person had no direct or indirect influence or control (204A-1(b)(3)(i)). Write down why each such
          account qualifies.
        </li>
        <li>
          <strong>Automatic investment plans.</strong> No transaction report for trades under an automatic investment
          plan, including dividend reinvestment (204A-1(b)(3)(ii)). The holdings still appear in holdings reports.
        </li>
        <li>
          <strong>Duplicate statements.</strong> No transaction report if it would duplicate broker confirmations or
          statements you hold, received within 30 days of quarter end (204A-1(b)(3)(iii)).
        </li>
        <li>
          <strong>Securities that are not reportable.</strong> 204A-1(e)(10) excludes direct US government obligations,
          bankers' acceptances, bank CDs, commercial paper and high quality short-term debt, money market fund shares,
          shares of open-end funds other than reportable funds, and unit investment trusts invested only in such funds.
        </li>
      </ul>

      <h2>How does the one-access-person exception work?</h2>
      <p>
        Rule 204A-1(d) says that if you have only one access person (yourself), you are not required to submit reports to
        yourself or to obtain your own approval for IPO or limited offering investments, "if you maintain records of all
        of your holdings and transactions that this section would otherwise require you to report." The code itself is
        still required, along with your own acknowledgment. In practice, keep account statements on the same schedule a
        report would follow, so an examiner sees a holdings record each year and transaction records each quarter. The
        moment you hire a second access person, the exception ends: both of you report, and someone other than the
        reporting person should review each report and pre-approval.
      </p>

      <h2>What records must you keep?</h2>
      <p>
        <a href="https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2">Rule 204-2</a> splits the
        records between two paragraphs:
      </p>
      <ul>
        <li>
          <strong>(a)(12)</strong>: (i) the code in effect, or in effect at any time in the past five years; (ii) any
          violation and the action taken; (iii) the written acknowledgments of each current supervised person and anyone
          who was one in the past five years.
        </li>
        <li>
          <strong>(a)(13)</strong>: (i) each access person report, including broker statements used in its place; (ii)
          the names of current access persons and those in the past five years; (iii) each decision approving an IPO or
          limited offering purchase and the reasons, kept for at least five years after the end of the fiscal year of
          approval.
        </li>
      </ul>
      <p>
        Violation records and access person reports follow the general rule in 204-2(e)(1): five years from the end of
        the fiscal year of the last entry, the first two in an appropriate office.
      </p>

      <h2>What goes in Form ADV Part 2A Item 11?</h2>
      <p>
        <a href="https://www.sec.gov/about/forms/formadv-part2.pdf">Item 11.A</a> asks an SEC-registered adviser to
        briefly describe its code of ethics and explain that it will provide a copy to any client or prospective client
        on request. Items 11.B to 11.D cover conflicts when you recommend securities in which you have a material
        financial interest, invest in the same securities you recommend, or trade at about the same time as clients.
        For a small firm that buys the same stocks for itself and its clients, 11.C and 11.D need a real answer about
        how personal trades are timed against client trades. You do not have to answer 11.B to 11.D for securities that
        are not reportable securities. Review this when you file the{' '}
        <Link to="/guides/form-adv-annual-amendment-deadline">annual Form ADV amendment</Link>.
      </p>
      <p>
        Plumb puts the 10-day, quarterly and annual dates on your{' '}
        <Link to="/guides/new-ria-compliance-calendar">compliance calendar</Link>, stores each report, statement,
        acknowledgment and pre-approval as a dated record, and includes them in the exam binder export.
      </p>
    </>
  );
}
