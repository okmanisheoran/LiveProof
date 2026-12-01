import { ArrowRight } from 'lucide-react'
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from 'react'

type FlowButtonProps =
  | ({
      as?: 'button'
      children: ReactNode
      className?: string
    } & Omit<
      ButtonHTMLAttributes<HTMLButtonElement>,
      'children' | 'className'
    >)
  | ({
      as: 'a'
      children: ReactNode
      className?: string
    } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children' | 'className'>)

const flowClasses =
  'group relative inline-flex shrink-0 items-center justify-center gap-1 overflow-hidden border-[1.5px] border-current/40 bg-transparent text-sm font-semibold transition-all duration-[600ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-transparent hover:text-white active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current motion-reduce:transition-none'

function FlowButtonContent({ children }: { children: ReactNode }) {
  return (
    <>
      <ArrowRight
        aria-hidden="true"
        className="absolute left-[-25%] z-[9] h-4 w-4 stroke-current transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:left-3 group-hover:stroke-white group-focus-visible:left-3 group-focus-visible:stroke-white"
      />
      <span className="relative z-[1] -translate-x-1 transition-transform duration-[800ms] ease-out group-hover:translate-x-2 group-focus-visible:translate-x-2 motion-reduce:transition-none">
        {children}
      </span>
      <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#111111] opacity-0 transition-all duration-[800ms] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:h-[220px] group-hover:w-[220px] group-hover:opacity-100 group-focus-visible:h-[220px] group-focus-visible:w-[220px] group-focus-visible:opacity-100 motion-reduce:transition-none" />
      <ArrowRight
        aria-hidden="true"
        className="absolute right-3 z-[9] h-4 w-4 stroke-current transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:right-[-25%] group-hover:stroke-white group-focus-visible:right-[-25%] group-focus-visible:stroke-white"
      />
    </>
  )
}

export function FlowButton(props: FlowButtonProps) {
  if (props.as === 'a') {
    const { as: _as, children, className, ...anchorProps } = props
    return (
      <a {...anchorProps} className={`${flowClasses} ${className ?? ''}`}>
        <FlowButtonContent>{children}</FlowButtonContent>
      </a>
    )
  }

  const { as: _as, children, className, ...buttonProps } = props
  return (
    <button
      {...buttonProps}
      className={`${flowClasses} ${className ?? ''}`}
      disabled={buttonProps.disabled}
    >
      <FlowButtonContent>{children}</FlowButtonContent>
    </button>
  )
}
