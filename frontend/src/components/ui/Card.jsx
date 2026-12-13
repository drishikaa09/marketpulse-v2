const Card = ({ title, subtitle, actions, children, className = '' }) => (
  <section className={`relative rounded-xl border border-[rgba(120,170,255,.14)] bg-[#101b2b]/95 shadow-[0_12px_35px_rgba(0,0,0,.18)] before:pointer-events-none before:absolute before:inset-x-4 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-cyan-300/30 before:to-transparent ${className}`}>
    {title || subtitle || actions ? (
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(120,170,255,.10)] px-4 py-3">
        <div>
          {title ? (
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          ) : null}
          {subtitle ? (
            <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
      </div>
    ) : null}
    <div className="p-4">{children}</div>
  </section>
);

export default Card;
