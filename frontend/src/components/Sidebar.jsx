import { Avatar, Button, Menu, Typography } from 'antd'
import {
  BarChart3, Hand, History, LayoutDashboard, LogOut, Settings,
  Upload, WandSparkles,
} from 'lucide-react'
import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

const userItems = [
  { key: '/dashboard', label: 'Operations overview', icon: <LayoutDashboard size={17}/> },
  { key: '/prediction', label: 'Recognition console', icon: <Upload size={17}/> },
  { key: '/sentence-builder', label: 'Sentence builder', icon: <WandSparkles size={17}/> },
  { key: '/history', label: 'Session history', icon: <History size={17}/> },
  { key: '/analytics', label: 'Analytics', icon: <BarChart3 size={17}/> },
  { key: '/profile', label: 'Profile & settings', icon: <Settings size={17}/> },
]

const adminItems = [
  { key: '/admin', label: 'Administration', icon: <LayoutDashboard size={17}/> },
]

export default function Sidebar({ admin = false, compact = false, onNavigate }) {
  const { user, logoutSession } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const items = useMemo(() => admin ? adminItems : userItems, [admin])
  const selectedKey = items.find((item) => item.key === pathname)?.key
    || items.find((item) => item.key !== '/dashboard' && item.key !== '/admin' && pathname.startsWith(item.key))?.key
    || items[0].key

  const leave = () => {
    logoutSession()
    navigate('/login')
    onNavigate?.()
  }

  return (
    <div className={`ops-sidebar-content ${compact ? 'is-compact' : ''}`}>
      <button className="ops-brand" type="button" onClick={() => { navigate('/dashboard'); onNavigate?.() }}>
        <span className="ops-brand-icon"><Hand size={19}/></span>
        <span><strong>SignSpeak</strong><small>FIELD OPERATIONS</small></span>
      </button>
      <Typography.Text className="ops-nav-label">WORKSPACE</Typography.Text>
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[selectedKey]}
        items={items}
        onClick={({ key }) => { navigate(key); onNavigate?.() }}
        className="ops-menu"
      />
      <div className="ops-sidebar-footer">
        <div className="ops-user">
          <Avatar size={36}>{user?.full_name?.[0]?.toUpperCase() || 'U'}</Avatar>
          <span><strong>{user?.full_name || 'Operator'}</strong><small>{user?.role || 'USER'} SESSION</small></span>
        </div>
        <Button type="text" icon={<LogOut size={16}/>} onClick={leave}>Sign out</Button>
      </div>
    </div>
  )
}
