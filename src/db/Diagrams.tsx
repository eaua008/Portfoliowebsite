/* Small SVG diagrams that give each project some technical detail. */

interface Col {
  name: string;
  key?: 'PK' | 'FK';
}
interface Table {
  name: string;
  x: number;
  y: number;
  cols: Col[];
}

const W = 128;
const HEAD = 22;
const ROW = 17;

function TableBox({ t }: { t: Table }) {
  const h = HEAD + t.cols.length * ROW + 6;
  return (
    <g transform={`translate(${t.x} ${t.y})`}>
      <rect width={W} height={h} rx={7} fill="#0e0f22" stroke="rgba(148,163,184,0.28)" />
      <rect width={W} height={HEAD} rx={7} fill="rgba(196,181,253,0.12)" />
      <rect y={HEAD - 7} width={W} height={7} fill="rgba(196,181,253,0.12)" />
      <text x={10} y={15} fontSize={11} fontFamily="JetBrains Mono, monospace" fill="#e2e8f0">
        {t.name}
      </text>
      {t.cols.map((c, i) => (
        <g key={c.name} transform={`translate(0 ${HEAD + 13 + i * ROW})`}>
          <text x={10} fontSize={10} fontFamily="JetBrains Mono, monospace" fill={c.key ? '#ddd6fe' : '#94a3b8'}>
            {c.name}
          </text>
          {c.key && (
            <text x={W - 10} textAnchor="end" fontSize={8.5} fontFamily="JetBrains Mono, monospace" fill={c.key === 'PK' ? '#fbbf24' : '#c4b5fd'}>
              {c.key}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

/** Simplified entity-relationship view of the Civixia database. */
export function CivixiaSchema() {
  const tables: Table[] = [
    { name: 'residents', x: 6, y: 8, cols: [{ name: 'res_id', key: 'PK' }, { name: 'full_name' }, { name: 'address' }, { name: 'archived_at' }] },
    { name: 'document_requests', x: 196, y: 8, cols: [{ name: 'id', key: 'PK' }, { name: 'res_id', key: 'FK' }, { name: 'doc_type' }, { name: 'status' }, { name: 'barcode' }] },
    { name: 'users', x: 6, y: 128, cols: [{ name: 'id', key: 'PK' }, { name: 'username' }, { name: 'role' }] },
    { name: 'audit_log', x: 196, y: 140, cols: [{ name: 'id', key: 'PK' }, { name: 'user_id', key: 'FK' }, { name: 'action' }] },
  ];
  return (
    <svg viewBox="0 0 330 222" className="w-full h-auto" role="img" aria-label="Simplified Civixia database schema">
      {/* residents 1 ── * document_requests */}
      <path d="M134 61 C 165 61, 165 61, 196 61" stroke="#c4b5fd" strokeWidth={1.4} fill="none" />
      <path d="M190 55 L196 61 L190 67" stroke="#c4b5fd" strokeWidth={1.4} fill="none" />
      {/* users 1 ── * audit_log */}
      <path d="M134 170 C 165 170, 165 188, 196 188" stroke="#c4b5fd" strokeWidth={1.4} fill="none" />
      <path d="M190 182 L196 188 L190 194" stroke="#c4b5fd" strokeWidth={1.4} fill="none" />
      {tables.map((t) => (
        <TableBox key={t.name} t={t} />
      ))}
    </svg>
  );
}

/** Data flow of the Nexus console engine. */
export function NexusFlow() {
  const box = (x: number, y: number, w: number, title: string, sub: string, accent = false) => (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={46} rx={8} fill={accent ? 'rgba(196,181,253,0.1)' : '#0e0f22'} stroke={accent ? 'rgba(196,181,253,0.5)' : 'rgba(148,163,184,0.28)'} />
      <text x={12} y={19} fontSize={11} fontFamily="Inter, sans-serif" fontWeight={600} fill="#e2e8f0">
        {title}
      </text>
      <text x={12} y={35} fontSize={9.5} fontFamily="JetBrains Mono, monospace" fill="#94a3b8">
        {sub}
      </text>
    </g>
  );
  const arrow = (d: string) => (
    <g>
      <path d={d} stroke="#c4b5fd" strokeWidth={1.4} fill="none" markerEnd="url(#nx-arrow)" />
    </g>
  );
  return (
    <svg viewBox="0 0 330 176" className="w-full h-auto" role="img" aria-label="Nexus Inventory Engine data flow">
      <defs>
        <marker id="nx-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L8 4 L0 8 z" fill="#c4b5fd" />
        </marker>
      </defs>
      {box(4, 8, 140, 'Keyboard poller', 'non-blocking input')}
      {box(186, 8, 140, 'State arrays', 'STL containers', true)}
      {box(4, 118, 140, 'ANSI renderer', 'table views')}
      {box(186, 118, 140, 'File streams', 'validated I/O')}
      {arrow('M144 31 L184 31')}
      {arrow('M230 54 L230 116')}
      {arrow('M200 54 C 170 90, 120 90, 90 116')}
      <text x={238} y={90} fontSize={9} fontFamily="JetBrains Mono, monospace" fill="#64748b">
        save / load
      </text>
    </svg>
  );
}
