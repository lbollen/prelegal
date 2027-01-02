import type { Agreement } from "@/lib/documents/agreement";
import type { Inline } from "@/lib/documents/terms";

function runStyle({ bold, term, placeholder }: Inline): string | undefined {
  const classes = [
    bold && "font-bold",
    term && "underline decoration-dotted underline-offset-2",
    placeholder && "rounded bg-brand-yellow/25 px-1 text-brand-navy",
  ];
  return classes.filter(Boolean).join(" ") || undefined;
}

function Runs({ content }: { content: Inline[] }) {
  return content.map((run, index) =>
    run.href ? (
      <a key={index} href={run.href} target="_blank" rel="noreferrer" className="text-brand-blue underline">
        {run.text}
      </a>
    ) : (
      <span key={index} className={runStyle(run)}>
        {run.text}
      </span>
    ),
  );
}

const CELL = "border border-zinc-400 p-2 text-left align-top whitespace-pre-line break-words";

export function AgreementPreview({ agreement }: { agreement: Agreement }) {
  return (
    <article className="bg-white p-6 font-serif text-sm leading-relaxed text-zinc-900 shadow sm:p-10">
      <h2 className="mb-4 text-2xl font-bold text-brand-navy">{agreement.title}</h2>
      <h3 className="font-bold text-brand-navy">{agreement.introTitle}</h3>
      <p>
        <Runs content={agreement.intro} />
      </p>

      {agreement.sections.map((section) => (
        <section key={section.title} className="mt-4">
          <h3 className="font-bold text-brand-navy">{section.title}</h3>
          {section.hint && <p className="text-xs text-brand-gray">{section.hint}</p>}
          {section.paragraphs?.map((content, index) => (
            <p key={index} className="mt-1 break-words whitespace-pre-line">
              <Runs content={content} />
            </p>
          ))}
          {section.choices?.map((choice, index) => (
            <p key={index} className="mt-1 flex gap-2">
              <span role="img" aria-label={choice.checked ? "Selected" : "Not selected"}>
                {choice.checked ? "☒" : "☐"}
              </span>
              <span>
                <Runs content={choice.content} />
              </span>
            </p>
          ))}
        </section>
      ))}

      <p className="mt-6">{agreement.signingStatement}</p>
      <table className="mt-3 w-full table-fixed border-collapse">
        <thead>
          <tr>
            <td className={CELL} />
            <th scope="col" className={CELL}>{agreement.partyHeadings[0]}</th>
            <th scope="col" className={CELL}>{agreement.partyHeadings[1]}</th>
          </tr>
        </thead>
        <tbody>
          {agreement.signatureRows.map((row) => (
            <tr key={row.label} className={row.completedOnSigning ? "h-12" : undefined}>
              <th scope="row" className={CELL}>
                {row.label}
                {row.hint && <span className="block text-xs font-normal text-brand-gray">{row.hint}</span>}
              </th>
              <td className={CELL}><Runs content={[row.party1]} /></td>
              <td className={CELL}><Runs content={[row.party2]} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-6 text-xs text-brand-gray">
        <Runs content={agreement.attribution} />
      </p>

      <hr className="my-10 border-zinc-300" />

      <h2 className="mb-4 text-2xl font-bold text-brand-navy">{agreement.standardTerms.title}</h2>
      {agreement.standardTerms.clauses.map((clause, index) => (
        <div key={index} className="mb-3 flex" style={{ marginLeft: `${clause.depth}rem` }}>
          <span className="w-10 shrink-0">{clause.number}</span>
          <p className="min-w-0 break-words">
            <Runs content={clause.content} />
          </p>
        </div>
      ))}
      {agreement.standardTerms.attribution && (
        <p className="mt-6 text-xs text-brand-gray">
          <Runs content={agreement.standardTerms.attribution} />
        </p>
      )}
    </article>
  );
}
