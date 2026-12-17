import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Skeleton } from 'antd'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Home from './pages/Home.jsx'
import LoginFixed from './pages/LoginFixed.jsx'
import Prediction from './pages/Prediction.jsx'
import SentenceBuilder from './pages/SentenceBuilder.jsx'

const Register = lazy(() => import('./pages/Register.jsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const History = lazy(() => import('./pages/History.jsx'))
const Analytics = lazy(() => import('./pages/Analytics.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard.jsx'))

export default function App() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl p-8"><Skeleton active paragraph={{ rows: 5 }}/></div>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginFixed />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/prediction" element={<ProtectedRoute><Prediction /></ProtectedRoute>} />
        <Route path="/sentence-builder" element={<ProtectedRoute><SentenceBuilder /></ProtectedRoute>} />
        <Route path="/history" element={<ProtectedRoute><History /></ProtectedRoute>} />
        <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute admin><AdminDashboard /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
