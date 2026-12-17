export default function Section({ id, className = '', children }) {
  return <section id={id} className={`relative mx-auto max-w-7xl px-6 py-20 sm:py-28 ${className}`}>{children}</section>
}

export function SectionHeading({ eyebrow, title, subtitle, centered = true }) {
  return <div className={centered ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl'}>
    {eyebrow && <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-electric-400">{eyebrow}</p>}
    <h2 className="text-3xl font-semibold text-white sm:text-5xl">{title}</h2>
    {subtitle && <p className="mt-5 leading-7 text-slate-400">{subtitle}</p>}
  </div>
}
