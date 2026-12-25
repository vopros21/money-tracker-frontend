import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import s from './Layout.module.css'

const nav = [
  { to: '/',         label: 'Dashboard',        icon: '▲' },
  { to: '/update',   label: 'Update balances',  icon: '✎' },
  { to: '/income',   label: 'Income',           icon: '+' },
  { to: '/accounts', label: 'Accounts',         icon: '◈' },
]

export default function Layout() {
  const { pathname } = useLocation()
  // Another page starts at its top, not where the last one was scrolled to
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div className={s.shell}>
      <nav className={s.sidebar} aria-label="Pages">
        <div className={s.logo}>money</div>
        {nav.map(n => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            className={({ isActive }) => `${s.item} ${isActive ? s.active : ''}`}
          >
            <span className={s.icon} aria-hidden="true">{n.icon}</span>
            {n.label}
          </NavLink>
        ))}
      </nav>
      <main className={s.main}>
        <Outlet />
      </main>
    </div>
  )
}
