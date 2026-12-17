export default function EmptyState({ image, title, description, actionLabel, onAction }) {
  return (
    <div className="glass grid min-h-80 place-items-center p-8 text-center">
      <div className="max-w-md">
        {image ? (
          <img src={image} alt="" className="mx-auto h-28 w-28 object-contain" onError={(event) => { event.currentTarget.style.display = 'none' }}/>
        ) : (
          <div className="mx-auto grid h-28 w-28 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-violet-500/20 to-electric-500/10">
            <span className="text-4xl text-violet-400">•••</span>
          </div>
        )}
        <h3 className="mt-5 text-xl text-white">{title}</h3>
        <p className="mt-3 text-sm leading-6 text-slate-400">{description}</p>
        {actionLabel && <button type="button" onClick={onAction} className="btn-primary mt-6">{actionLabel}</button>}
      </div>
    </div>
  )
}
