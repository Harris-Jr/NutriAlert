import Papa from 'papaparse';
import { useState, type ReactNode } from 'react';
import { errMsg } from '../api';

/**
 * Upload a CSV → preview → send rows to the API. `toRow` converts each CSV
 * record (header → value) to the JSON row the API expects.
 */
export function CsvImport<T>({
  columns,
  example,
  toRow,
  onImport,
  extra,
}: {
  columns: { name: string; hint: string }[];
  example: string;
  toRow: (r: Record<string, string>) => T;
  onImport: (rows: T[]) => Promise<{ created: number; updated?: number; errors: { row: number; message: string }[] }>;
  extra?: ReactNode;
}) {
  const [rows, setRows] = useState<T[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; updated?: number; errors: { row: number; message: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = (file: File) => {
    setResult(null);
    setParseError(null);
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
      complete: (res) => {
        try {
          setRows(res.data.map(toRow));
        } catch (e) {
          setParseError(errMsg(e));
        }
      },
      error: (e) => setParseError(e.message),
    });
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([example], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card">
      <h3>CSV columns</h3>
      <table className="table compact">
        <tbody>
          {columns.map((c) => (
            <tr key={c.name}>
              <td className="mono">{c.name}</td>
              <td className="muted">{c.hint}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        <button className="btn ghost" onClick={download}>
          Download template
        </button>
        <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      </div>
      {extra}
      {parseError && <div className="error-box">{parseError}</div>}
      {rows.length > 0 && !result && (
        <div className="row">
          <span>{rows.length} rows ready.</span>
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                setResult(await onImport(rows));
              } catch (e) {
                setParseError(errMsg(e));
              } finally {
                setBusy(false);
              }
            }}>
            {busy ? 'Importing…' : `Import ${rows.length} rows`}
          </button>
        </div>
      )}
      {result && (
        <div className={result.errors.length ? 'note bad' : 'note'}>
          Imported {result.created}
          {result.updated ? `, updated ${result.updated}` : ''}.{' '}
          {result.errors.length > 0 && `${result.errors.length} rows had problems:`}
          {result.errors.length > 0 && (
            <ul>
              {result.errors.slice(0, 50).map((e) => (
                <li key={e.row}>
                  Row {e.row}: {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
