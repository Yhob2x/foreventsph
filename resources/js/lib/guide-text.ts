export type GuideBlock = { kind: 'heading' | 'text'; text: string } | { kind: 'list'; items: string[] }

/** The plain text of a guide (WP-5.2): an empty line starts a paragraph, "## " a heading, "- " a list item. Never HTML. */
export function guideBlocks(body: string): GuideBlock[] {
  const blocks: GuideBlock[] = []
  let open = false
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim()
    const last = blocks.at(-1)
    if (line === '') open = false
    else if (line.startsWith('## ')) {
      blocks.push({ kind: 'heading', text: line.slice(3).trim() })
      open = false
    } else if (/^[-*•] /.test(line)) {
      if (last?.kind === 'list') last.items.push(line.slice(2).trim())
      else blocks.push({ kind: 'list', items: [line.slice(2).trim()] })
      open = false
    } else if (open && last?.kind === 'text') last.text += ` ${line}`
    else {
      blocks.push({ kind: 'text', text: line })
      open = true
    }
  }
  return blocks
}
