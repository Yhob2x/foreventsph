import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** The last safety net: a page that fails while drawing shows this instead of nothing. Plain links, because the app is gone. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // Back and Forward change only the address now; load that page.
  reload = () => window.location.reload()
  componentDidCatch() {
    window.addEventListener('popstate', this.reload)
  }
  componentWillUnmount() {
    window.removeEventListener('popstate', this.reload)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <h1 role="alert" className="text-3xl font-semibold tracking-tight">This page stopped working</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">Reload it to continue. What you already saved is safe.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button type="button" size="lg" onClick={this.reload}>Reload</Button>
          <Button asChild variant="outline" size="lg"><a href="/">Back to home</a></Button>
        </div>
      </main>
    )
  }
}
