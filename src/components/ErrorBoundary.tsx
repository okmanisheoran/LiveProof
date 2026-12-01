import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('LiveProof encountered a rendering error.', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          className="mx-auto flex min-h-screen w-full max-w-xl flex-col items-center justify-center gap-4 px-4 text-center text-slate-900"
        >
          <h1 className="text-2xl font-bold">LiveProof needs to restart</h1>
          <p className="text-sm text-slate-600">
            Something unexpected interrupted the app. Your camera frames stay
            on this device. Reload the page to try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-lg bg-teal-300 px-5 py-2.5 font-semibold text-white hover:bg-teal-200"
          >
            Reload LiveProof
          </button>
        </main>
      )
    }

    return this.props.children
  }
}
