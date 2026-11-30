// Affiche une réponse de FAQ faite de blocs (voir src/data/faq.js).
export default function FaqAnswer({ blocks, className = '' }) {
  return (
    <div className={`flex flex-col gap-3 font-body text-gris ${className}`}>
      {blocks.map((b, i) => {
        if (typeof b === 'string') return <p key={i}>{b}</p>
        if (b.ol)
          return (
            <ol key={i} className="flex flex-col gap-2">
              {b.ol.map((x, j) => (
                <li key={j} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-clair text-[12px] font-semibold tabular-nums text-noir">{j + 1}</span>
                  <span className="pt-px">{x}</span>
                </li>
              ))}
            </ol>
          )
        if (b.ul)
          return (
            <ul key={i} className="list-disc pl-5">
              {b.ul.map((x, j) => <li key={j}>{x}</li>)}
            </ul>
          )
        if (b.table)
          return (
            <table key={i} className="w-full max-w-[560px] border-collapse text-left">
              <thead>
                <tr className="border-b border-ligne">
                  {b.table.head.map((h, j) => (
                    <th key={j} scope="col" className={`pb-2 text-[13px] font-semibold uppercase tracking-[0.04em] text-noir ${j ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.table.rows.map(([a, c], j) => (
                  <tr key={j} className="border-b border-ligne last:border-0">
                    <td className="py-2.5 pr-4">{a}</td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-noir">{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        if (b.note)
          return (
            <div key={i} className="rounded-2xl border border-marque/30 bg-marque/[0.07] px-4 py-4 lg:px-5">
              <p className="font-semibold text-noir">{b.note.title}</p>
              <ol className="mt-2.5 flex flex-col gap-2">
                {b.note.items.map((x, j) => (
                  <li key={j} className="flex gap-3 text-noir">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-marque text-[12px] font-semibold tabular-nums text-white">{j + 1}</span>
                    <span className="pt-px">{x}</span>
                  </li>
                ))}
              </ol>
            </div>
          )
        return null
      })}
    </div>
  )
}
