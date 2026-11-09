import { Link } from 'react-router-dom';
import type { GuideMeta } from './types';

export const meta: GuideMeta = {
  slug: 'first-sec-exam-new-ria',
  title: 'First SEC exam for a new RIA: what to expect',
  description:
    'How a first SEC exam of a newly registered adviser works: who examines, the call and request letter, interviews, the deficiency letter and 30-day reply.',
  published: '2026-11-09',
  updated: '2026-11-09',
  answer:
    'The SEC Division of Examinations does not publish when it will examine a new adviser, but its fiscal year 2027 priorities say it will prioritize never-examined advisers, "with particular emphasis on recently registered advisers". Most exams start with a call to the CCO and a request letter. Staff usually allow two weeks for the initial production, interview key people, and send a disposition letter. A deficiency letter typically asks for a written reply within 30 days.',
  sources: [
    {
      label: 'SEC Division of Examinations, Fiscal Year 2027 Examination Priorities (Oct 2026)',
      url: 'https://www.sec.gov/files/2027-exam-priorities.pdf',
    },
    {
      label: 'SEC Division of Examinations, The SEC Exam Handbook: A Practical Guide on Process and Engagement',
      url: 'https://www.sec.gov/files/exam-handbook.pdf',
    },
    {
      label: 'SEC press release 2026-99, Division of Examinations announces new exam handbook (1 Oct 2026)',
      url: 'https://www.sec.gov/newsroom/press-releases/2026-99-secs-division-examinations-announces-new-exam-handbook',
    },
    {
      label: 'SEC Risk Alert, Observations from Examinations of Newly-Registered Advisers (27 Mar 2023)',
      url: 'https://www.sec.gov/files/risk-alert-newly-registered-ias-032723.pdf',
    },
    {
      label: 'SEC Risk Alert, Investment Advisers: Assessing Risks, Scoping Examinations, and Requesting Documents (6 Sep 2023)',
      url: 'https://www.sec.gov/files/risk-alert-ia-risk-and-requesting-documents-090623.pdf',
    },
    {
      label: 'SEC Risk Alert, Examinations Observations Regarding Investment Adviser Annual Compliance Reviews (14 Sep 2026)',
      url: 'https://www.sec.gov/files/examinations-observations-regarding-investment-adviser-annual-compliance-review-091426.pdf',
    },
    {
      label: 'Rule 206(4)-7, compliance procedures and practices, 17 CFR 275.206(4)-7 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.206(4)-7',
    },
    {
      label: 'Rule 204-2, books and records, 17 CFR 275.204-2 (eCFR)',
      url: 'https://www.ecfr.gov/current/title-17/chapter-II/part-275/section-275.204-2',
    },
  ],
  faq: [
    {
      q: 'How soon after registering will the SEC examine my firm?',
      a: 'The SEC does not publish a timetable. Its March 2023 risk alert says the Division has prioritized examining newly registered advisers within a reasonable period of time after registration becomes effective, and the fiscal year 2027 priorities keep that emphasis. Treat the record as live from the day you register.',
    },
    {
      q: 'Does being picked for an exam mean the SEC suspects a problem?',
      a: 'Not by itself. The SEC Exam Handbook says the reason for a particular exam is non-public and that being selected is not, in itself, a signal that something is wrong. The length of time since registration or the last exam is one of the listed selection factors.',
    },
    {
      q: 'How long do I have to answer the request letter?',
      a: 'The handbook says the Commission expects records to be available within 24 hours in most circumstances, but in practice staff usually give two weeks for the initial request. Ask early if you need an extension or rolling production; the handbook says reasonable requests will be granted where appropriate.',
    },
    {
      q: 'Do I have to respond to a deficiency letter?',
      a: 'Staff will request a written response describing the steps taken or planned, typically within 30 days of the letter date. The other two disposition outcomes, concluded and concluded without findings, do not ask for a response.',
    },
  ],
  related: ['sec-exam-document-request-list', 'ria-books-and-records-retention', 'new-ria-compliance-calendar', 'new-ria-first-90-days'],
  cta: 'checklist',
};

export default function Body() {
  return (
    <>
      <p>
        A first SEC exam of a small adviser is mostly a document exercise. The staff ask for a defined
        review period's records, interview the people who run the firm, compare what they find with your
        Form ADV and your written policies, and then write to you. The process is described in the
        Division of Examinations'{' '}
        <a href="https://www.sec.gov/files/exam-handbook.pdf">SEC Exam Handbook</a>, published on 1 October
        2026, which the SEC said "replaces and expands upon the previous examination brochure". This page
        follows that handbook and the Division's published priorities and risk alerts. It is general
        information, not legal advice.
      </p>

      <h2>Who examines a newly registered RIA?</h2>
      <p>
        For an SEC-registered adviser, the Division of Examinations, through its Investment
        Adviser/Investment Company Examination Program. The handbook says exams are generally staffed by
        one or more examiners, an exam manager and an assistant director at a minimum, and that the team
        designates a lead point of contact for you. Advisers registered with a state rather than the SEC are
        examined by their state securities regulator instead.
      </p>

      <h2>When will the SEC examine a new adviser?</h2>
      <p>
        There is no published timetable. The{' '}
        <a href="https://www.sec.gov/files/2027-exam-priorities.pdf">Fiscal Year 2027 Examination Priorities</a>,
        published in October 2026, say in section I.C: "The Division will continue to prioritize
        examinations of advisers that have never been examined, with particular emphasis on recently
        registered advisers. These examinations evaluate, among other things, the adviser's compliance with
        regulatory requirements and its processes for identifying, addressing, and disclosing risks and
        conflicts of interest." The fiscal year 2026 priorities used the same emphasis.
      </p>
      <p>
        The{' '}
        <a href="https://www.sec.gov/files/risk-alert-newly-registered-ias-032723.pdf">March 2023 risk alert on newly registered advisers</a>{' '}
        adds that the Division has prioritized examining them "within a reasonable period of time after the
        adviser's SEC registration has become effective". The handbook lists "the length of time since
        registration or the last examination" among its risk factors, alongside tips, complaints, disciplinary
        history and access to client assets. It also says being selected "is not, in itself, a signal that
        something is wrong".
      </p>

      <h2>How does an SEC exam start?</h2>
      <ol>
        <li>
          <strong>A call.</strong> "Most examinations begin with a brief call from staff to the chief
          compliance officer (CCO) or other regulatory contact to announce the exam." Few exams are
          unannounced; when one is, the request is handed over on arrival.
        </li>
        <li>
          <strong>The request letter.</strong> A letter formally notifies you and includes the initial request
          for information, made under section 204(a) of the Advisers Act. It says how to format and send the
          records. See the <Link to="/guides/sec-exam-document-request-list">document request list guide</Link>{' '}
          for what it typically covers.
        </li>
        <li>
          <strong>The response window.</strong> The handbook says the Commission expects records to be
          available within 24 hours in most circumstances, but "in practice, the staff usually provides two
          weeks to produce records in response to the initial information request". Supplemental requests
          follow during the exam with response times that vary.
        </li>
        <li>
          <strong>Before the letter arrives</strong>, staff will "likely review your filings and websites". The
          handbook notes that current, accurate filings make exams more efficient.
        </li>
      </ol>

      <h2>Is the exam on site or remote?</h2>
      <p>
        Either, or both. Staff may hold an initial interview with the CCO, then schedule further interviews
        throughout the exam, and "may conduct an on-site visit", usually with notice of the start date.
        Interviews are often by videoconference. The handbook says staff do not record or transcribe meetings
        and do not consent to recording, transcription or automated notetaking tools. The 2023 risk alert says interviews help
        staff assess "tone at the top and culture of compliance". In a one-person firm, that interview is
        with you.
      </p>

      <h2>What do examiners focus on in a new adviser?</h2>
      <p>
        The 2023 risk alert says exams of newly registered advisers often focus on whether the firm has
        identified and addressed conflicts of interest, given clients full and fair disclosure, and adopted
        an effective compliance program. It reported issues in three areas:
      </p>
      <table>
        <thead>
          <tr>
            <th>Area</th>
            <th>What the staff observed</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Compliance policies and procedures (Rule 206(4)-7)</td>
            <td>
              Risk areas such as fee billing not covered; policies with no procedures to enforce them;
              off-the-shelf manuals not tailored to the business; a CCO with too little time; outsourced
              functions not monitored; no business continuity or succession plan
            </td>
          </tr>
          <tr>
            <td>Disclosure documents and filings</td>
            <td>
              Omissions or inaccuracies about fees, services, assets under management, disciplinary
              information, websites and conflicts; late or missing annual and material updates
            </td>
          </tr>
          <tr>
            <td>Marketing</td>
            <td>
              Inaccurate statements about experience or credentials, third-party rankings and performance;
              factual claims the adviser could not substantiate
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        The fiscal year 2027 priorities add that exams "will also typically analyze an adviser's annual
        compliance review", and list Regulation S-P incident response, customer notification and service
        provider oversight as a focus (see{' '}
        <Link to="/guides/reg-s-p-vendor-oversight">Reg S-P vendor oversight</Link>). The Division's{' '}
        <a href="https://www.sec.gov/files/examinations-observations-regarding-investment-adviser-annual-compliance-review-091426.pdf">September 2026 risk alert</a>{' '}
        on annual compliance reviews notes that advisers must keep the records documenting each review,
        which Rule 204-2(a)(17)(ii) requires.
      </p>

      <h2>How does an SEC exam end?</h2>
      <p>
        After interviews and analysis, staff typically hold an exit conference to discuss any issues, and ask
        senior management to attend. You can correct misunderstandings and describe fixes there. Then comes a
        disposition letter, which under 15 U.S.C. 78d-5(b) is due within 180 days of the later of the end of
        any on-site portion or receipt of all requested records. It says one of three things: the exam has
        concluded; it has concluded without findings; or staff request corrective action. The handbook calls
        the third a deficiency letter and says "most examinations conclude with such a letter".
      </p>
      <p>
        A deficiency letter asks you to respond in writing with the steps taken or planned. "We will typically
        request that you respond within 30 days of the date of the deficiency letter." Staff aim to send any
        further comments within 60 days of your response. The handbook also says that a letter's silence on an
        activity does not mean the activity complies, and that staff may refer matters to the Division of
        Enforcement or other regulators.
      </p>

      <h2>What can a new adviser do now?</h2>
      <p>
        Keep the records the rules already require, dated as you go, so the request letter is a retrieval
        task. That means the policies in effect, each annual review, code of ethics reports, a copy of every
        advertisement, and brochure and Form CRS delivery dates. The{' '}
        <Link to="/guides/ria-books-and-records-retention">books and records retention guide</Link> covers
        how long, and the <Link to="/guides/new-ria-compliance-calendar">compliance calendar</Link> covers
        when. Plumb keeps adopted policy versions, annual review reports, marketing review records and the
        vendor register as dated entries, and exports them as an exam binder indexed by request category.
      </p>
    </>
  );
}
