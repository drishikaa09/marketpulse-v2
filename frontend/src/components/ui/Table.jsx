const ALIGN_CLASSES = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const Table = ({ columns = [], rows = [], rowKey = 'id' }) => (
  <div className="max-h-[calc(100vh-18rem)] overflow-auto rounded-lg border border-[rgba(120,170,255,.08)]">
    <table className="min-w-full divide-y divide-[rgba(120,170,255,.10)] text-sm tabular-nums">
      <thead className="sticky top-0 z-10 bg-[#0d1726]/95">
        <tr>
          {columns.map((column) => (
            <th
              key={column.key}
              scope="col"
              className={`whitespace-nowrap px-3 py-2 text-xs font-semibold tracking-wide text-slate-600 uppercase ${ALIGN_CLASSES[column.align] || ALIGN_CLASSES.left}`}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[rgba(120,170,255,.07)] bg-[#101b2b]/60">
        {rows.map((row, rowIndex) => {
          const key =
            typeof rowKey === 'function' ? rowKey(row, rowIndex) : row[rowKey] ?? rowIndex;
          return (
            <tr key={key} className="hover:bg-cyan-400/[0.035]">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`px-3 py-2.5 text-slate-700 ${ALIGN_CLASSES[column.align] || ALIGN_CLASSES.left}`}
                >
                  {column.render ? column.render(row) : row[column.key] ?? '—'}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export default Table;
