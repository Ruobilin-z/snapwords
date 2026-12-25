import { NavLink } from 'react-router-dom'
import { BookOpen, House, Layers, Star } from 'lucide-react'

interface BottomNavProps {
  dueCount: number
}

export function BottomNav({ dueCount }: BottomNavProps) {
  return (
    <div className="bottom-nav-wrap">
      <nav className="bottom-nav" aria-label="主导航">
        <NavLink to="/" end className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
          <span className="nav-icon">
            <House size={21} strokeWidth={2.1} aria-hidden="true" />
          </span>
          <span className="nav-label">首页</span>
        </NavLink>
        <NavLink to="/photos" className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
          <span className="nav-icon">
            <Layers size={21} strokeWidth={2.1} aria-hidden="true" />
          </span>
          <span className="nav-label">照片</span>
        </NavLink>
        <NavLink to="/favorites" className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
          <span className="nav-icon">
            <Star size={21} strokeWidth={2.1} aria-hidden="true" />
          </span>
          <span className="nav-label">收藏</span>
        </NavLink>
        <NavLink to="/review" className={({ isActive }) => `nav-item ${isActive ? 'is-active' : ''}`}>
          <span className="nav-icon">
            <BookOpen size={21} strokeWidth={2.1} aria-hidden="true" />
            {dueCount > 0 && (
              <span className="nav-badge" aria-label={`今天有 ${dueCount} 个词需要复习`}>
                {dueCount > 99 ? '99+' : dueCount}
              </span>
            )}
          </span>
          <span className="nav-label">复习</span>
        </NavLink>
      </nav>
    </div>
  )
}
