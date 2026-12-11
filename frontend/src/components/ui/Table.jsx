const ALIGN_CLASSES = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const Table = ({ columns = [], rows = [], rowKey = 'id' }) => (
  <div className="max-h-[calc(100vh-18rem)] overflow-auto">
    <table className="min-w-full divide-y divide-slate-200 text-sm">
      <thead className="sticky top-0 z-10 bg-slate-50">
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
      <tbody className="divide-y divide-slate-100 bg-white">
        {rows.map((row, rowIndex) => {
          const key =
            typeof rowKey === 'function' ? rowKey(row, rowIndex) : row[rowKey] ?? rowIndex;
          return (
            <tr key={key} className="hover:bg-slate-50/70">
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
