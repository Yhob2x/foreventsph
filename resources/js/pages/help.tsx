import { useEffect, useState } from 'react'
import { AskUs } from '@/components/help/help-chat'
import { QuestionList } from '@/components/help/question-list'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { searchHelp } from '@/lib/help-topics'

/** Every ready answer with a search (WP-9.34). /help#id opens one answer. */
export function HelpPage() {
  usePageTitle('Help')
  const [text, setText] = useState('')
  const [target] = useState(() => window.location.hash.slice(1))
  useEffect(() => { if (target) document.getElementById(target)?.scrollIntoView() }, [target])
  const topics = searchHelp(text)
  const count = topics.reduce((sum, topic) => sum + topic.items.length, 0)

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Help</h1>
      <label className="mt-6 block text-sm font-medium">
        Search the answers
        <Input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="For example: refund, verified, photos" className="mt-1 h-11 font-normal" />
      </label>
      <p role="status" className="mt-2 min-h-5 text-sm text-muted-foreground">
        {text.trim() && (count === 0 ? 'No answer found. Try one other word, or ask us below.' : `${count} ${count === 1 ? 'answer' : 'answers'}`)}
      </p>
      {topics.map((topic) => (
        <section key={topic.id} aria-labelledby={`topic-${topic.id}`} className="mt-8">
          <h2 id={`topic-${topic.id}`} className="mb-3 text-lg font-semibold">{topic.title}</h2>
          <QuestionList items={topic.items} open={target} />
        </section>
      ))}
      <div className="mt-12"><AskUs /></div>
    </div>
  )
}

export default HelpPage
