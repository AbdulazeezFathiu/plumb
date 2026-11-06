/* Short blocks shared by the landing page and /product: where Plumb fits next to a consultant or
   Smartria, what applies to state-registered firms, and how the optional AI pre-review works.
   Keep every line true to the product: the consultant seat is the read-only team seat, the AI
   switch is the firm setting `ai_prereview` (off by default for new firms, the owner turns it on; it
   also governs screenshot text extraction; never used by the free website check). */
import { Link } from 'react-router-dom';

export function FitsGrid() {
  return (
    <div className="fits">
      <div className="fit">
        <span className="label">Have a compliance consultant?</span>
        <h3>Plumb works alongside them.</h3>
        <p>
          Plumb does not write your policies, run mock exams or sit through an exam with you. It keeps the everyday record
          between their visits. Give your consultant a read-only seat: they see and export everything, change nothing, and your
          annual review starts with the evidence already in order.
        </p>
      </div>
      <div className="fit">
        <span className="label">Already have Smartria through XYPN?</span>
        <h3>Keep it. Here is what Plumb adds.</h3>
        <p>
          A tamper-evident log of every marketing review, promoter and ratings registers built around the December 2025 risk
          alert, and a one-click indexed exam binder. Plus a written policies starter and an annual review you complete and
          sign.
        </p>
      </div>
      <div className="fit">
        <span className="label">State-registered?</span>
        <h3>Most of the record still applies.</h3>
        <p>
          Your state examiner asks for the same kinds of records: marketing reviews, testimonials and awards, deadlines,
          vendors. Form CRS and the federal Marketing Rule and Reg S-P texts are SEC items; your state's advertising rules
          (often based on NASAA's model rule) and privacy rules apply instead. Set your firm to state-registered and the
          calendar and Form CRS items adjust.
        </p>
      </div>
    </div>
  );
}

export function AiNote({ long = false }: { long?: boolean }) {
  return (
    <div className="ai-note">
      <span className="label">About the AI</span>
      <p>
        Every review runs Plumb's fixed rule checks. On top of those, an optional AI pre-review (Anthropic's Claude) can read
        the marketing text and add items, each labeled as AI. It is off until your firm's owner turns it on in the firm
        settings, and the same switch lets Plumb read the text of screenshots you upload. The free website check never uses AI.
        Anthropic does not train on API inputs by default and deletes them within 30 days. You make every decision.
        {long && (
          <>
            {' '}
            The AI provider is listed with the other subprocessors in the <Link to="/dpa#subprocessors">DPA</Link>.
          </>
        )}
      </p>
    </div>
  );
}
