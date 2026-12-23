import { Component } from 'react'
import type { ReactNode } from 'react'

interface ErrorBoundaryState {
  hasError: boolean
  detail: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, detail: '' }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { hasError: true, detail: error instanceof Error ? error.message : 'Unexpected error' }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return <main id="main" className="shell single-page">
      <div className="eyebrow accent"><span className="line"/> Recovery</div>
      <h1 className="page-title">Something went wrong.</h1>
      <p className="page-intro">This screen hit an unexpected error. Your work stays in this tab unless you reload the app.</p>
      <div className="actions">
        <button type="button" className="button primary" onClick={() => this.setState({ hasError: false, detail: '' })}>Try again</button>
        <button type="button" className="button secondary" onClick={() => window.location.reload()}>Reload the app</button>
      </div>
      <p className="hint">Technical detail: {this.state.detail || 'Unknown error'}</p>
    </main>
  }
}
