import { Link } from 'react-router-dom'

export function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" className="brand" aria-label="SnapWords 首页" onClick={onClick}>
      <span className="brand-sticker" aria-hidden="true">
        <span className="brand-letter">S</span>
        <span className="brand-spark" />
      </span>
      <span className="brand-name">
        Snap<span>Words</span>
      </span>
    </Link>
  )
}
