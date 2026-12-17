import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Drawer, Layout, Space, Typography } from 'antd'
import { motion } from 'framer-motion'
import { Menu as MenuIcon, Wifi } from 'lucide-react'
import AlphabetDrift from '../components/AlphabetDrift.jsx'
import NeuralAuraBackground from '../components/NeuralAuraBackground.jsx'
import Sidebar from '../components/Sidebar.jsx'
import api from '../services/api'
import { updateSW } from '../pwa.js'
import { useAuth } from '../context/AuthContext.jsx'
import { panelEntrance } from '../motion/variants.js'

const { Header, Content, Sider } = Layout

export default function DashboardLayout({ children, admin = false }) {
  const { user } = useAuth()
  const motionPreferenceKey = `sign_motion_effects_${user?.id || user?.email || 'guest'}`
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [clock, setClock] = useState(() => new Date())
  const [apiOnline, setApiOnline] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [ambientEffects, setAmbientEffects] = useState(() => localStorage.getItem(motionPreferenceKey) !== 'false')

  useEffect(() => {
    setAmbientEffects(localStorage.getItem(motionPreferenceKey) !== 'false')
    const onMotionPreference = (event) => setAmbientEffects(Boolean(event.detail))
    window.addEventListener('signspeak-motion-effects', onMotionPreference)
    return () => window.removeEventListener('signspeak-motion-effects', onMotionPreference)
  }, [motionPreferenceKey])

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000)
    const checkApi = () => api.get('/api/health')
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false))
    checkApi()
    const healthTimer = window.setInterval(checkApi, 30000)
    const onUpdate = () => setUpdateReady(true)
    window.addEventListener('signspeak-update-ready', onUpdate)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(healthTimer)
      window.removeEventListener('signspeak-update-ready', onUpdate)
    }
  }, [])

  return (
    <Layout className="ops-layout">
      <motion.div
        className="tactical-atmosphere"
        aria-hidden="true"
        animate={ambientEffects
          ? { x: ['-2%', '2%', '-2%'], y: ['0%', '3%', '0%'], opacity: [0.55, 0.8, 0.55] }
          : { opacity: 0 }}
        transition={{ duration: 42, ease: 'easeInOut', repeat: ambientEffects ? Infinity : 0 }}
      />
      <NeuralAuraBackground active={ambientEffects} variant="ops"/>
      <AlphabetDrift active={ambientEffects}/>
      <Sider width={252} className="ops-sider">
        <Sidebar admin={admin}/>
      </Sider>
      <Layout className="ops-main">
        <Header className="ops-header">
          <Button
            className="ops-mobile-menu"
            type="text"
            aria-label="Open navigation"
            icon={<MenuIcon size={20}/>}
            onClick={() => setMobileMenuOpen(true)}
          />
          <div className="ops-header-title">
            <Typography.Text className="ops-overline">SECURE WORKSPACE</Typography.Text>
            <Typography.Text strong>{admin ? 'Administration' : 'Recognition operations'}</Typography.Text>
          </div>
          <Space size={20} className="ops-header-meta">
            <span className="ops-connection">
              <Badge status={apiOnline ? 'success' : 'error'}/>
              <span>{apiOnline ? 'SYSTEM ONLINE' : 'API UNAVAILABLE'}</span>
            </span>
            <span className="ops-clock"><Wifi size={14}/>{clock.toLocaleTimeString([], { hour12: false })}</span>
            <span className="ops-header-user">{user?.full_name || 'Operator'}</span>
          </Space>
        </Header>
        <Content className="ops-content">
          {updateReady && (
            <Alert
              className="ops-update-alert"
              type="info"
              showIcon
              message="An update is ready"
              action={<Button size="small" onClick={() => updateSW(true)}>Reload</Button>}
              closable
              onClose={() => setUpdateReady(false)}
            />
          )}
          <motion.div variants={panelEntrance} initial="hidden" animate="visible">
            {children}
          </motion.div>
        </Content>
      </Layout>
      <Drawer
        title="Navigation"
        placement="left"
        width={280}
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        className="ops-mobile-drawer"
      >
        <Sidebar admin={admin} compact onNavigate={() => setMobileMenuOpen(false)}/>
      </Drawer>
    </Layout>
  )
}
