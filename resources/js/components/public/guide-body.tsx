import { guideBlocks } from '@/lib/guide-text'

/** A guide's text, also used as the preview in the admin form. */
export function GuideBody({ text }: { text: string }) {
  return (
    <div className="grid gap-4 leading-relaxed text-pretty wrap-anywhere">
      {guideBlocks(text).map((block, i) => block.kind === 'heading'
        ? <h2 key={i} className="mt-4 text-xl font-bold tracking-tight text-balance first:mt-0">{block.text}</h2>
        : block.kind === 'list'
          ? <ul key={i} className="grid list-disc gap-2 pl-5 marker:text-brand">{block.items.map((item, j) => <li key={j}>{item}</li>)}</ul>
          : <p key={i}>{block.text}</p>)}
    </div>
  )
}
