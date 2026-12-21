import { ownerUsageGuide } from "@/features/agent-access/usage-guide";

const sectionTitle = "text-title font-semibold";
const bodyText = "text-body/6";

export const AgentUsageGuideLead = () => (
  <p className={`${bodyText} text-muted-foreground`}>{ownerUsageGuide.lead}</p>
);

// Everything below the guide's header (Paper 14.4): steps, Item fields,
// saving and the failure table.
export const AgentUsageGuideBody = () => (
  <>
    <ol className="flex flex-col gap-6">
      {ownerUsageGuide.steps.map(({ title, text }, index) => (
        <li key={title} className="flex flex-col gap-2">
          <h2 className={sectionTitle}>
            <span className="text-subtle-foreground">{index + 1}.</span> {title}
          </h2>
          <p className={bodyText}>{text}</p>
          {index === ownerUsageGuide.steps.length - 1 && (
            <dl className="flex flex-col pt-3">
              {ownerUsageGuide.fields.map(({ term, text: definition }) => (
                <div
                  key={term}
                  className="flex flex-col gap-1 border-t border-divider px-1 py-3.5 last:border-b sm:flex-row sm:gap-4"
                >
                  <dt className={`${bodyText} w-32 shrink-0 font-semibold`}>
                    {term}
                  </dt>
                  <dd className={`${bodyText} min-w-0 text-muted-foreground`}>
                    {definition}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ol>
    <section className="flex flex-col gap-2">
      <h2 className={sectionTitle}>Saving with Create</h2>
      <p className={bodyText}>{ownerUsageGuide.saving}</p>
    </section>
    <section className="flex flex-col gap-2">
      <h2 className={sectionTitle}>When something goes wrong</h2>
      <div className="overflow-hidden rounded-md border border-border bg-card">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="h-10 border-b border-border text-label font-medium text-muted-foreground">
              <th scope="col" className="w-[38%] px-5 font-medium sm:w-54">
                Outcome
              </th>
              <th scope="col" className="px-5 font-medium">
                What the agent does
              </th>
            </tr>
          </thead>
          <tbody>
            {ownerUsageGuide.outcomes.map(({ outcome, action }) => (
              <tr
                key={outcome}
                className="border-b border-divider align-top last:border-0"
              >
                <th scope="row" className="px-5 py-3.5 text-body font-semibold">
                  {outcome}
                </th>
                <td className="px-5 py-3.5 text-body text-muted-foreground">
                  {action}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  </>
);
