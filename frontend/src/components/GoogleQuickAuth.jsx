import { useEffect, useState } from 'react'
import { Check, ChevronRight, Sparkles, UserPlus, Zap } from 'lucide-react'
import { googleDemoLogin, googleLogin } from '../services/authService'

const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client'
const SAVED_PROFILES_KEY = 'signspeak_google_quick_profiles'
let googleIdentityPromise

function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google)

  if (!googleIdentityPromise) {
    googleIdentityPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      const timeout = window.setTimeout(() => {
        reject(new Error('Google Identity Services timed out while loading'))
      }, 15000)

      script.src = GOOGLE_IDENTITY_SCRIPT
      script.async = true
      script.defer = true
      script.onload = () => {
        window.clearTimeout(timeout)
        if (window.google?.accounts?.id) resolve(window.google)
        else reject(new Error('Google Identity Services did not initialize'))
      }
      script.onerror = () => {
        window.clearTimeout(timeout)
        reject(new Error('Google Identity Services could not be loaded'))
      }
      document.head.appendChild(script)
    }).catch((error) => {
      googleIdentityPromise = undefined
      throw error
    })
  }

  return googleIdentityPromise
}

function readSavedProfiles() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_PROFILES_KEY) || '[]')
    return Array.isArray(parsed) ? parsed.slice(0, 3) : []
  } catch {
    return []
  }
}

function saveQuickProfile(profile) {
  const existing = readSavedProfiles().filter((item) => item.email !== profile.email)
  localStorage.setItem(SAVED_PROFILES_KEY, JSON.stringify([profile, ...existing].slice(0, 3)))
}

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.56-5.15 3.56-8.66Z"/>
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24Z"/>
      <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.11Z"/>
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.11c.95-2.84 3.6-4.95 6.72-4.95Z"/>
    </svg>
  )
}

export default function GoogleQuickAuth({ onToken, onError, busy, setBusy, buttonId = 'google-signin-button' }) {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  const [googleStatus, setGoogleStatus] = useState(clientId ? 'loading' : 'quick-local')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [savedProfiles, setSavedProfiles] = useState(readSavedProfiles)
  const [customForm, setCustomForm] = useState({ full_name: '', email: '' })

  useEffect(() => {
    if (!clientId) {
      setGoogleStatus('quick-local')
      return undefined
    }

    let active = true
    setGoogleStatus('loading')

    loadGoogleIdentity().then((google) => {
      if (!active) return

      google.accounts.id.initialize({
        client_id: clientId,
        auto_select: true,
        cancel_on_tap_outside: false,
        callback: async (response) => {
          if (!response.credential) {
            onError('Google did not return a sign-in credential. Please try again.')
            return
          }
          setBusy(true)
          onError('')
          try {
            const { data } = await googleLogin(response.credential)
            await onToken(data.access_token, data.user)
          } catch (requestError) {
            onError(requestError.response?.data?.detail || 'Google sign-in failed. Check that both OAuth client IDs match.')
          } finally {
            setBusy(false)
          }
        },
      })

      const button = document.getElementById(buttonId)
      if (button) {
        google.accounts.id.renderButton(button, {
          theme: 'filled_blue',
          size: 'large',
          shape: 'pill',
          width: 360,
          text: 'continue_with',
        })
      }
      google.accounts.id.prompt()
      setGoogleStatus('ready')
    }).catch(() => {
      if (!active) return
      setGoogleStatus('load-error')
    })

    return () => {
      active = false
    }
  }, [buttonId, clientId, onError, onToken, setBusy])

  const loginWithLocalGoogle = async (profile) => {
    const email = profile.email.trim().toLowerCase()
    const fullName = profile.full_name.trim() || email.split('@')[0]
    if (!email.includes('@')) {
      onError('Enter a valid Google email address.')
      return
    }
    setBusy(true)
    onError('')
    try {
      const { data } = await googleDemoLogin({ full_name: fullName, email })
      const saved = { full_name: fullName, email }
      saveQuickProfile(saved)
      setSavedProfiles(readSavedProfiles())
      setPickerOpen(false)
      await onToken(data.access_token, data.user)
    } catch (requestError) {
      onError(requestError.response?.data?.detail || 'Could not sign in with quick Google mode.')
    } finally {
      setBusy(false)
    }
  }

  const handleInstantButton = () => {
    if (savedProfiles.length === 1 && !pickerOpen) {
      loginWithLocalGoogle(savedProfiles[0])
      return
    }
    setPickerOpen((open) => !open)
  }

  return (
    <div className="mb-6">
      {clientId ? (
        <>
          <div id={buttonId} className="flex min-h-11 justify-center"/>
          {googleStatus === 'loading' && <p role="status" className="mt-3 text-center text-xs text-slate-400">Loading Google One Tap sign-in…</p>}
          {googleStatus === 'load-error' && <p role="alert" className="mt-3 text-center text-xs text-red-300">Google sign-in could not load. Check your connection and try again.</p>}
        </>
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleInstantButton}
            className="group relative flex h-12 w-full items-center justify-center gap-3 overflow-hidden rounded-full border border-white/20 bg-white px-5 text-sm font-semibold text-slate-900 shadow-[0_10px_28px_rgba(56,189,248,0.22)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(56,189,248,0.34)] disabled:opacity-60"
          >
            <GoogleGlyph/>
            <span>
              {savedProfiles.length === 1
                ? `Continue as ${savedProfiles[0].full_name}`
                : 'Continue with Google'}
            </span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold text-sky-700">
              <Zap size={11}/> FAST
            </span>
          </button>

          {savedProfiles.length === 0 && !pickerOpen && (
            <button
              type="button"
              disabled={busy}
              onClick={() => loginWithLocalGoogle({ full_name: 'Google Guest', email: 'guest.signspeak@gmail.com' })}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-4 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-60"
            >
              <Zap size={13} className="text-emerald-400"/> 1-Click Instant Guest Sign-In
            </button>
          )}

          {savedProfiles.length > 0 && (
            <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
              <span>Quick profile saved on this browser</span>
              <button
                type="button"
                onClick={() => setPickerOpen((open) => !open)}
                className="font-semibold text-electric-400 hover:underline"
              >
                {pickerOpen ? 'Hide options' : 'Switch account'}
              </button>
            </div>
          )}

          {pickerOpen && (
            <div className="rounded-2xl border border-electric-400/25 bg-navy-900/90 p-4 backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-electric-400">
                  <Sparkles size={13}/> Quick Google Access
                </p>
                <span className="text-[10px] text-slate-400">Local fast mode</span>
              </div>

              {savedProfiles.length === 0 && !pickerOpen && (
            <button
              type="button"
              disabled={busy}
              onClick={() => loginWithLocalGoogle({ full_name: 'Google Guest', email: 'guest.signspeak@gmail.com' })}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/12 px-4 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-60"
            >
              <Zap size={13} className="text-emerald-400"/> 1-Click Instant Guest Sign-In
            </button>
          )}

          {savedProfiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {savedProfiles.map((profile) => (
                    <button
                      key={profile.email}
                      type="button"
                      disabled={busy}
                      onClick={() => loginWithLocalGoogle(profile)}
                      className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left transition hover:border-electric-400/45 hover:bg-white/[0.08]"
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-electric-500 text-xs font-bold text-white">
                        {profile.full_name?.[0]?.toUpperCase() || 'G'}
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate text-xs text-white">{profile.full_name}</strong>
                        <small className="block truncate text-[11px] text-slate-400">{profile.email}</small>
                      </span>
                      <ChevronRight size={15} className="text-slate-400"/>
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => loginWithLocalGoogle({ full_name: 'Google Guest', email: 'guest.signspeak@gmail.com' })}
                className="mt-3 flex w-full items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5 text-left text-xs text-emerald-200 transition hover:bg-emerald-500/20"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <Check size={14} className="text-emerald-400"/> 1-Click Instant Demo (guest.signspeak@gmail.com)
                </span>
                <ChevronRight size={14}/>
              </button>

              <div className="mt-3 border-t border-white/10 pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <UserPlus size={12}/> Or connect with your Google name &amp; email:
                </p>
                <div className="grid gap-2">
                  <input
                    type="text"
                    placeholder="Full name (e.g. Alex)"
                    value={customForm.full_name}
                    onChange={(event) => setCustomForm((prev) => ({ ...prev, full_name: event.target.value }))}
                    className="h-9 rounded-lg border border-white/10 bg-white/5 px-3 text-xs text-white outline-none focus:border-electric-400/50"
                  />
                  <div className="flex gap-2">
                    <input
                      type="email"
                      placeholder="yourname@gmail.com"
                      value={customForm.email}
                      onChange={(event) => setCustomForm((prev) => ({ ...prev, email: event.target.value }))}
                      className="h-9 flex-1 rounded-lg border border-white/10 bg-white/5 px-3 text-xs text-white outline-none focus:border-electric-400/50"
                    />
                    <button
                      type="button"
                      disabled={busy || !customForm.email.trim()}
                      onClick={() => loginWithLocalGoogle(customForm)}
                      className="rounded-lg bg-gradient-to-r from-violet-500 to-electric-500 px-3 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                    >
                      Go
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-white/10"/>
        <span className="text-xs text-slate-500">or continue with email</span>
        <span className="h-px flex-1 bg-white/10"/>
      </div>
    </div>
  )
}
