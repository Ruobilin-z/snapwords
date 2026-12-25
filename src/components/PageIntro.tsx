import type { ReactNode } from 'react'

interface PageIntroProps {
  eyebrow: string
  title: string
  subtitle?: string
  action?: ReactNode
}

export function PageIntro({ eyebrow, title, subtitle, action }: PageIntroProps) {
  return (
    <header className="page-intro">
      <div className="page-intro-row">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
        {action && <div className="page-intro-action">{action}</div>}
      </div>
    </header>
  )
}
