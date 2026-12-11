const Card = ({ title, subtitle, actions, children, className = '' }) => (
  <section className={`rounded-md border border-slate-200 bg-white ${className}`}>
    {title || subtitle || actions ? (
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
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
