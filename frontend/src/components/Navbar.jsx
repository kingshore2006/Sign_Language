import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Hand } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

export default function Navbar() {
  const { user } = useAuth()
  const navigate = useNavigate()
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.07] bg-navy-950/75 backdrop-blur-2xl">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-6">
        <Link to="/" className="group flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 via-sky-500 to-teal-400 shadow-[0_8px_22px_rgba(56,189,248,0.3)] transition duration-300 group-hover:scale-105">
            <Hand size={20} className="text-white"/>
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            Sign<span className="text-gradient">Speak</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-8 md:flex">
          <a href="#how-it-works" className="text-sm font-medium text-slate-300 transition hover:text-white">How it works</a>
          <a href="#alphabet-explorer" className="text-sm font-medium text-slate-300 transition hover:text-white">Alphabet Guide</a>
          <a href="#features" className="text-sm font-medium text-slate-300 transition hover:text-white">Features</a>
          {user && (
            <Link to="/sentence-builder" className="text-sm font-medium text-teal-300 transition hover:text-teal-200">
              Video Sentence
            </Link>
          )}
        </nav>
        <button
          className="btn-primary !rounded-full !px-5 !py-2.5 text-sm"
          onClick={() => navigate(user ? '/prediction' : '/login')}
        >
          {user ? 'Open Console' : 'Sign in'} <ArrowRight size={15}/>
        </button>
      </div>
    </header>
  )
}
