import { useCallback, useState } from 'react'
import { ArrowLeft, Eye, EyeOff, Hand, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { login, getMe } from '../services/authService'
import { useAuth } from '../context/AuthContext.jsx'
import GoogleQuickAuth from '../components/GoogleQuickAuth.jsx'
import NeuralAuraBackground from '../components/NeuralAuraBackground.jsx'

function getLoginError(requestError, fallback) {
  const detail = requestError.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (typeof item === 'string' ? item : item?.msg))
      .filter((message) => typeof message === 'string' && message.length > 0)
    if (messages.length) return messages.join(' ')
  }
  if (!requestError.response) return 'Sign-in service is unavailable. Start the backend and check VITE_API_URL.'
  return fallback
}

export default function LoginFixed() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const { user, loginSession } = useAuth()

  const finishLogin = useCallback(async (token, profile = null) => {
    localStorage.setItem('sign_token', token)
    try {
      const userData = profile || (await getMe()).data
      loginSession(token, userData)
      navigate('/dashboard')
    } catch (requestError) {
      localStorage.removeItem('sign_token')
      throw requestError
    }
  }, [loginSession, navigate])

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await login(form)
      await finishLogin(data.access_token, data.user)
    } catch (requestError) {
      setError(getLoginError(requestError, 'Unable to sign in. Please check your details.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative grid min-h-screen overflow-hidden bg-navy-950 lg:grid-cols-[1.1fr_.9fr]">
      <NeuralAuraBackground active variant="hero"/>

      <aside className="relative z-10 hidden overflow-hidden border-r border-white/10 p-12 lg:flex lg:flex-col lg:justify-between" style={{ background: 'linear-gradient(145deg, rgba(17,26,69,0.72), rgba(7,11,31,0.88))' }}>
        <div aria-hidden="true" className="absolute inset-0 opacity-20" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.12) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.12) 1px,transparent 1px)', backgroundSize: '56px 56px' }}/>
        <Link to="/" className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-electric-500 shadow-[0_0_24px_rgba(139,92,246,0.45)]"><Hand/></span>
          <strong className="font-display text-xl text-white">SignSpeak</strong>
        </Link>
        <div className="relative max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-electric-400/25 bg-electric-500/10 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-electric-400">
            <Sparkles size={13}/> 21-Point Hand Landmark + CNN Engine
          </div>
          <h1 className="mt-5 text-6xl font-semibold leading-tight text-white">Every gesture<br/><span className="text-gradient">has a voice.</span></h1>
          <p className="mt-6 max-w-lg text-slate-300">Upload a hand photo or use live camera capture with real-time skeletal landmark detection, high-confidence recognition, and instant voice output.</p>
          <div className="mt-8 grid max-w-md grid-cols-2 gap-3 text-xs text-slate-300">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur">
              <strong className="block text-sm text-white">24 ASL Letters</strong>
              <span className="text-slate-400">A–Y (J &amp; Z motion excluded)</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur">
              <strong className="block text-sm text-white">1-Click Access</strong>
              <span className="text-slate-400">Instant Google sign-in ready</span>
            </div>
          </div>
        </div>
        <div className="relative flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck size={15} className="text-mint-400"/> Encrypted workspace · Real-time landmark verification
        </div>
      </aside>

      <main className="relative z-10 grid place-items-center px-6 py-14">
        <form onSubmit={submit} className="glass w-full max-w-md p-7 sm:p-9">
          <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white">
            <ArrowLeft size={16}/> Back to home
          </Link>

          {user && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
              <span>Signed in as <strong>{user.full_name || user.email}</strong></span>
              <Link to="/dashboard" className="font-semibold text-emerald-300 underline hover:text-white">Go to Dashboard</Link>
            </div>
          )}

          <GoogleQuickAuth
            onToken={finishLogin}
            onError={setError}
            busy={busy}
            setBusy={setBusy}
            buttonId="google-signin-button"
          />

          <p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Welcome back</p>
          <h2 className="mt-2 text-3xl text-white">Sign in to your account</h2>
          <p className="mt-1.5 text-sm text-slate-400">Jump straight into the recognition console.</p>

          <label className="mt-6 block text-sm text-slate-300">Email address
            <div className="mt-2 flex h-12 items-center rounded-xl border border-white/10 bg-white/5 px-3 focus-within:border-electric-400/50">
              <Mail size={17} className="text-slate-500"/>
              <input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="name@example.com" className="h-full w-full bg-transparent px-3 outline-none"/>
            </div>
          </label>

          <label className="mt-4 block text-sm text-slate-300">Password
            <div className="mt-2 flex h-12 items-center rounded-xl border border-white/10 bg-white/5 px-3 focus-within:border-electric-400/50">
              <LockKeyhole size={17} className="text-slate-500"/>
              <input type={show ? 'text' : 'password'} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Enter your password" className="h-full w-full bg-transparent px-3 outline-none"/>
              <button type="button" onClick={() => setShow(!show)} className="text-slate-400">{show ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
            </div>
          </label>

          {error && <div role="alert" className="mt-5 rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-300">{error}</div>}

          <button disabled={busy} className="btn-primary mt-6 w-full justify-center">{busy ? 'Signing in...' : 'Sign in'}</button>
          <p className="mt-6 text-center text-sm text-slate-400">New to SignSpeak? <Link to="/register" className="font-semibold text-violet-400">Create account</Link></p>
        </form>
      </main>
    </div>
  )
}
