import { Navigate } from 'react-router-dom'
import { Skeleton } from 'antd'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({ children, admin = false }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="mx-auto max-w-3xl p-8"><Skeleton active paragraph={{ rows: 5 }}/></div>
  if (!user) return <Navigate to="/login" replace />
  if (admin && user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />
  return children
}
