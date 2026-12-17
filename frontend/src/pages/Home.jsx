import { Activity, BarChart3, FileText, History, ScanLine, Sparkles, UploadCloud, WandSparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import Hero from '../components/Hero.jsx'
import MainLayout from '../layouts/MainLayout.jsx'
import Section, { SectionHeading } from '../components/Section.jsx'
import SignAlphabetStrip from '../components/SignAlphabetStrip.jsx'
import VoiceButton from '../components/VoiceButton.jsx'

export default function Home() {
  const steps = [
    [UploadCloud,'Upload or capture','Choose a clear image or photograph a static hand gesture.'],
    [ScanLine,'Model inference','The CNN preprocesses it and evaluates 24 supported letters.'],
    [Sparkles,'See and hear the result','View the predicted letter, confidence, and top alternatives with voice output.'],
  ]
  const features = [
    [ScanLine,'Accurate predictions','Keras model inference with complete confidence reporting.'],
    [History, 'Full history','Review and manage saved predictions for your account.'],
    [BarChart3,'Analytics','Explore real letter frequency and daily activity trends.'],
    [WandSparkles,'Voice output','Hear each recognized letter through your browser speech engine.'],
  ]
  return (
    <MainLayout>
      <Hero />
      <Section id="how-it-works">
        <SectionHeading eyebrow="Simple workflow" title="From gesture to meaning" subtitle="A fast, guided recognition flow designed for clarity and accessibility." />
        <div className="mt-14 grid gap-5 md:grid-cols-3">{steps.map(([Icon,title,text],i)=><article key={title} className="glass p-6 transition duration-300 hover:-translate-y-1"><div className="flex items-start justify-between"><span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-electric-500"><Icon size={22}/></span><span className="font-display text-3xl font-semibold text-white/10">0{i+1}</span></div><h3 className="mt-8 text-xl text-white">{title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{text}</p></article>)}</div>
      </Section>
      <Section id="alphabet-explorer">
        <SectionHeading eyebrow="Supported alphabet" title="Interactive ASL hand-sign guide" subtitle="Click any of the 24 static letters to inspect the hand posture and hear it spoken. J and Z require motion." />
        <div className="glass mt-10 p-5 sm:p-6"><SignAlphabetStrip interactive/></div>
      </Section>
      <Section id="features">
        <SectionHeading eyebrow="Built for communication" title="A complete recognition workspace" subtitle="Recognize, review, analyze, build sentences, and hear results." />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{features.map(([Icon,title,text])=><article key={title} className="glass p-6 transition duration-300 hover:-translate-y-1"><span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-electric-500"><Icon size={21}/></span><h3 className="mt-6 text-lg text-white">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-400">{text}</p></article>)}</div>
      </Section>
      <Section id="benefits"><div className="glass grid items-center gap-10 p-8 md:grid-cols-[1fr_1.2fr] md:p-12"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Designed for impact</p><h2 className="mt-4 text-3xl font-semibold text-white sm:text-5xl">Make visual communication easier</h2></div><div className="grid gap-5 sm:grid-cols-2"><div><Activity className="text-violet-400"/><h3 className="mt-3 text-white">Accessible learning</h3><p className="mt-2 text-sm text-slate-400">Practice the static American sign alphabet.</p></div><div><FileText className="text-electric-400"/><h3 className="mt-3 text-white">Meaningful records</h3><p className="mt-2 text-sm text-slate-400">Export personal prediction history securely.</p></div></div></div></Section>
      <Section><div className="glass flex flex-col items-center justify-between gap-6 px-8 py-10 text-center sm:flex-row sm:text-left"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-electric-400">Voice demo</p><h2 className="mt-3 text-3xl text-white">Hear a recognized phrase</h2><p className="mt-2 text-slate-400">H · E · L · L · O</p></div><VoiceButton text="Hello" label="Hear it"/></div></Section>
      <Section><div className="glass relative overflow-hidden px-6 py-12 text-center sm:px-12"><div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-violet-500/10 to-electric-500/10"/><div className="relative"><h2 className="text-3xl font-semibold text-white sm:text-5xl">Ready to translate a gesture?</h2><p className="mx-auto mt-4 max-w-xl text-slate-400">Create a workspace and begin letter-level sign recognition.</p><Link to="/register" className="btn-primary mt-8">Create account</Link></div></div></Section>
    </MainLayout>
  )
}
