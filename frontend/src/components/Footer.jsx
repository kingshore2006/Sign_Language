import { Hand } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="border-t border-white/8">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-violet-500 to-electric-500"><Hand size={18}/></span>
            <strong className="font-display text-white">SignSpeak</strong>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-400">AI-Based Sign Language Recognition and Communication System for static letter-level recognition.</p>
        </div>
        <div>
          <h4 className="text-sm text-white">Product</h4>
          <div className="mt-4 space-y-3 text-sm text-slate-400">
            <Link to="/prediction" className="block hover:text-white">Recognition</Link>
            <Link to="/analytics" className="block hover:text-white">Analytics</Link>
          </div>
        </div>
        <div>
          <h4 className="text-sm text-white">Notice</h4>
          <p className="mt-4 text-sm leading-6 text-slate-400">Recognizes static letters A–Y. J and Z are intentionally excluded.</p>
        </div>
      </div>
    </footer>
  )
}
