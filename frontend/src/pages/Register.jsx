import { useCallback, useState } from 'react'
import { Eye, EyeOff, Hand } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { getMe, login, register } from '../services/authService'
import { useAuth } from '../context/AuthContext.jsx'
import GoogleQuickAuth from '../components/GoogleQuickAuth.jsx'
import NeuralAuraBackground from '../components/NeuralAuraBackground.jsx'

function getRegistrationError(requestError) {
  const detail = requestError.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (typeof item === 'string' ? item : item?.msg))
      .filter((message) => typeof message === 'string' && message.length > 0)
    if (messages.length) return messages.join(' ')
  }
  if (!requestError.response) return 'Account service is unavailable. Start the backend and check VITE_API_URL.'
  return 'Unable to create the account. Check your details and try again.'
}

export default function Register() {
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
  })
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const { loginSession } = useAuth()

  const finishGoogleAuth = useCallback(async (token, profile = null) => {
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
    setError('')

    const fullName = form.full_name.trim()
    const email = form.email.trim().toLowerCase()
    if (fullName.length < 2) {
      setError('Enter your full name using at least 2 characters.')
      return
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.')
      return
    }
    if (form.password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    setBusy(true)
    try {
      await register({
        full_name: fullName,
        email,
        phone: form.phone.trim() || null,
        password: form.password,
      })
      const { data } = await login({ email, password: form.password })
      await finishGoogleAuth(data.access_token, data.user)
    } catch (requestError) {
      setError(getRegistrationError(requestError))
    } finally {
      setBusy(false)
    }
  }

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-navy-950 px-6 py-10">
      <NeuralAuraBackground active variant="hero"/>
      <div className="glass relative z-10 w-full max-w-lg p-7 sm:p-9">
        <Link to="/" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-electric-500">
            <Hand size={19}/>
          </span>
          <strong className="font-display text-white">SignSpeak</strong>
        </Link>

        <p className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Create account</p>
        <h1 className="mt-2 mb-6 text-3xl text-white">Start translating today</h1>

        <GoogleQuickAuth
          onToken={finishGoogleAuth}
          onError={setError}
          busy={busy}
          setBusy={setBusy}
          buttonId="google-register-button"
        />

        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm text-slate-300">
            Full name
            <input
              name="full_name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
              value={form.full_name}
              onChange={updateField}
              className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-violet-400/50"
            />
          </label>

          <label className="block text-sm text-slate-300">
            Email address
            <input
              name="email"
              type="email"
              required
              maxLength={255}
              autoComplete="email"
              value={form.email}
              onChange={updateField}
              className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-violet-400/50"
            />
          </label>

          <label className="block text-sm text-slate-300">
            Phone (optional)
            <input
              name="phone"
              type="tel"
              maxLength={30}
              autoComplete="tel"
              value={form.phone}
              onChange={updateField}
              className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-violet-400/50"
            />
          </label>

          <label className="block text-sm text-slate-300">
            Password
            <div className="mt-2 flex h-12 items-center rounded-xl border border-white/10 bg-white/5 px-4">
              <input
                name="password"
                type={show ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={form.password}
                onChange={updateField}
                className="h-full w-full bg-transparent outline-none"
              />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={17}/> : <Eye size={17}/>}
              </button>
            </div>
          </label>

          <label className="block text-sm text-slate-300">
            Confirm password
            <input
              name="confirm"
              type={show ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={form.confirm}
              onChange={updateField}
              className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 outline-none focus:border-violet-400/50"
            />
          </label>

          {error && <div role="alert" className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-300">{error}</div>}

          <button disabled={busy} className="btn-primary w-full justify-center">
            {busy ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Already have an account? <Link to="/login" className="text-violet-400">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
