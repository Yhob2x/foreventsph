import { useEffect, useState } from 'react'
import { SearchIcon } from 'dafyn'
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
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">Help</h1>
        <p className="mt-2 text-muted-foreground">
          Search the answers or choose a topic. Not answered? <a href="#ask-us" className="font-medium text-brand-strong underline underline-offset-4">Ask us</a>, and a person answers.
        </p>
        <label className="mt-6 block text-sm font-medium">
          Search the answers
          <span className="relative mt-1 block">
            <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="For example: refund, verified, photos" className="h-12 pl-10 text-base font-normal md:text-base" />
          </span>
        </label>
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {text.trim() && (count === 0 ? 'No answer found. Try one other word, or ask us below.' : `${count} ${count === 1 ? 'answer' : 'answers'}`)}
        </p>
      </div>
      <div className="mt-4 lg:mt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
        {/* A row that scrolls sideways on phones, a list beside the answers on wide screens. Search results need no topics. */}
        {!text.trim() && (
          <nav aria-label="Help topics" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 lg:sticky lg:top-24 lg:self-start">
            <ul className="flex gap-2 py-1 sm:flex-wrap lg:flex-col lg:gap-0">
              {topics.map((topic) => (
                <li key={topic.id} className="shrink-0">
                  <a href={`#topic-${topic.id}`} className="flex min-h-11 items-center rounded-full border border-border px-3.5 text-sm font-medium whitespace-nowrap hover:bg-accent lg:min-h-10 lg:rounded-lg lg:border-0 lg:-ml-3 lg:px-3">{topic.title}</a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="min-w-0 lg:col-start-2">
          {topics.map((topic) => (
            <section key={topic.id} aria-labelledby={`topic-${topic.id}`} className="mt-10 lg:first:mt-0">
              <h2 id={`topic-${topic.id}`} className="mb-3 scroll-mt-24 text-xl font-semibold">{topic.title}</h2>
              <QuestionList items={topic.items} open={target} />
            </section>
          ))}
          <div id="ask-us" className="mt-12 scroll-mt-24 rounded-xl border border-border p-5 sm:p-6"><AskUs /></div>
        </div>
      </div>
    </div>
  )
}

export default HelpPage
