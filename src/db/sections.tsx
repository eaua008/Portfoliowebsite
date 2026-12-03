import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Github, KeyRound, Mail, Send } from 'lucide-react';
import { CivixiaSchema, NexusFlow } from './Diagrams';
import { about, contact, credentials, education, experiences, projects, skillCategories } from './content';

/* ------------------------------------------------------------------ */
/* Primitives: result-set style cards                                   */
/* ------------------------------------------------------------------ */

/** A card styled like a database result set: table name header, then content. */
export function Card({
  table,
  meta,
  accent = false,
  className = '',
  delay = 0,
  children,
}: {
  table: string;
  meta?: string;
  accent?: boolean;
  className?: string;
  delay?: number;
  children: ReactNode;
}) {
  return (
    <div className={`db-card ${accent ? 'db-card-accent' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      <div className="db-card-head">
        <span className="db-dot" />
        <span className="db-table">{table}</span>
        {meta && <span className="db-meta">{meta}</span>}
      </div>
      <div className="db-card-body">{children}</div>
    </div>
  );
}

function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-4 py-2.5 border-b border-white/[0.06] last:border-0">
      <span className="font-mono text-[11px] text-slate-500 pt-0.5">{name}</span>
      <span className="text-[14px] text-slate-200">{children}</span>
    </div>
  );
}

function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-block px-2 py-1 rounded-md bg-white/[0.04] border border-white/10 font-mono text-[11px] text-slate-300">{children}</span>;
}

function Label({ children }: { children: ReactNode }) {
  return <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-violet-300/70 mb-2">{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Sections as groups of cards placed in the 3D world                    */
/* ------------------------------------------------------------------ */

export interface PanelDef {
  /** width in CSS px on desktop (phones use the phone width) */
  w: number;
  node: ReactNode;
}

export interface DbSection {
  id: string;
  num: string;
  label: string;
  table: string;
  query: string;
  result: string;
  groups: PanelDef[][];
}

function ContactForm() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.message) return;
    setStatus('sending');
    try {
      const res = await fetch(contact.formEndpoint, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error(String(res.status));
      setStatus('success');
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch {
      setStatus('error');
    }
  };

  const field =
    'w-full rounded-md bg-[#0d0e20] border border-white/10 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15';

  return (
    <Card table="messages" meta="INSERT" delay={120}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-mono text-[11px] text-slate-500">name *</span>
            <input className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jane Doe" autoComplete="name" required />
          </label>
          <label className="block">
            <span className="font-mono text-[11px] text-slate-500">email *</span>
            <input type="email" className={field} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jane@example.com" autoComplete="email" required />
          </label>
        </div>
        <label className="block">
          <span className="font-mono text-[11px] text-slate-500">subject</span>
          <input className={field} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Internship opportunity" />
        </label>
        <label className="block">
          <span className="font-mono text-[11px] text-slate-500">message *</span>
          <textarea className={`${field} min-h-[110px] resize-none`} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell me about the role or project..." required />
        </label>
        <div className="flex items-center justify-between gap-3">
          <button type="submit" disabled={status === 'sending'} className="db-btn-primary disabled:opacity-60">
            <Send size={14} /> {status === 'sending' ? 'Sending...' : 'Send message'}
          </button>
          <span className="font-mono text-[11px] text-slate-600">COMMIT on send</span>
        </div>
        {status === 'success' && <p className="text-sm text-emerald-300 font-mono">1 row inserted. Thanks, I'll reply soon.</p>}
        {status === 'error' && <p className="text-sm text-rose-300 font-mono">Transaction failed. Please email me directly.</p>}
      </form>
    </Card>
  );
}

const aboutGroups: PanelDef[][] = [
  [
    {
      w: 420,
      node: (
        <Card table="profile" meta="id = 1">
          <Field name="name">Eijkim Maulit</Field>
          <Field name="role">Software Developer</Field>
          <Field name="location">{about.location}</Field>
          <Field name="school">Mapúa MMCM</Field>
          <Field name="program">BS Computer Science</Field>
          <Field name="direction">
            <span className="text-violet-200">{about.direction}</span>
          </Field>
        </Card>
      ),
    },
    {
      w: 600,
      node: (
        <Card table="profile.bio" meta="TEXT" delay={120}>
          <p className="text-xl font-semibold text-white leading-snug mb-5">{about.quote}</p>
          <div className="space-y-4 text-[14.5px] leading-relaxed text-slate-300">
            {about.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </Card>
      ),
    },
  ],
  about.highlights.map((h, i) => ({
    w: 460,
    node: (
      <Card table="focus_areas" meta={`row ${i + 1}`} accent={i === 1} delay={i * 100}>
        <div className="text-lg font-semibold text-white mb-2">{h.title}</div>
        <p className="text-[14.5px] leading-relaxed text-slate-300">{h.desc}</p>
      </Card>
    ),
  })),
];

const skillCard = (cat: (typeof skillCategories)[number], i: number): PanelDef => ({
  w: 500,
  node: (
    <Card table={`skills.${cat.title.toLowerCase().replace(/[^a-z]+/g, '_').replace(/_$/, '')}`} meta={`${cat.skills.length} rows`} delay={(i % 2) * 100}>
      <div className="text-lg font-semibold text-white mb-3">{cat.title}</div>
      <div className="grid grid-cols-[120px_1fr] font-mono text-[10px] uppercase tracking-wider text-slate-500 pb-2 border-b border-white/10">
        <span>name</span>
        <span>used_for</span>
      </div>
      {cat.skills.map((s) => (
        <div key={s.name} className="grid grid-cols-[120px_1fr] gap-3 py-2.5 border-b border-white/[0.06] last:border-0 items-start">
          <span className="font-mono text-[13px] text-violet-200">{s.name}</span>
          <span className="text-[13px] leading-snug text-slate-300">{s.desc}</span>
        </div>
      ))}
    </Card>
  ),
});

const projectGroups: PanelDef[][] = projects.map((p, i) => [
  {
    w: 580,
    node: (
      <Card table="projects" meta={`id = ${i + 1}`}>
        <div className="flex flex-wrap gap-2 mb-4">
          <Tag>{p.badge}</Tag>
          <Tag>{p.status}</Tag>
        </div>
        <h3 className="text-4xl font-bold tracking-tight text-white leading-none">{p.name}</h3>
        <div className="text-sm text-violet-200/80 mt-2">{p.type}</div>
        <p className="mt-5 text-[15px] leading-relaxed text-slate-200">{p.desc}</p>
        <div className="grid grid-cols-2 gap-5 mt-6">
          <div>
            <Label>problem</Label>
            <p className="text-[13.5px] leading-relaxed text-slate-400">{p.problem}</p>
          </div>
          <div>
            <Label>role</Label>
            <p className="text-[14px] font-medium text-slate-100">{p.role}</p>
          </div>
        </div>
      </Card>
    ),
  },
  {
    w: 460,
    node: (
      <Card table="project_features" meta={`project_id = ${i + 1}`} accent delay={140}>
        <Label>{i === 0 ? 'schema (simplified)' : 'data flow'}</Label>
        <div className="rounded-lg border border-white/[0.06] bg-[#0b0c1d] p-3 mb-5">{i === 0 ? <CivixiaSchema /> : <NexusFlow />}</div>
        <Label>key features</Label>
        <ul className="space-y-3">
          {p.features.map((f, j) => (
            <li key={j} className="flex gap-3 text-[13.5px] leading-relaxed text-slate-300">
              <span className="font-mono text-violet-300 shrink-0">{String(j + 1).padStart(2, '0')}</span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
        <Label>
          <span className="block mt-6">stack</span>
        </Label>
        <div className="flex flex-wrap gap-2">
          {p.tech.map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
        </div>
        <a href={p.github} target="_blank" rel="noopener noreferrer" className="db-btn-primary mt-6">
          <Github size={14} /> View repository <ArrowUpRight size={14} />
        </a>
      </Card>
    ),
  },
]);

const experienceGroups: PanelDef[][] = [
  experiences.map((e, i) => ({
    w: 480,
    node: (
      <Card table="experience" meta={e.time} accent={i === 1} delay={i * 140}>
        <Label>{e.kind}</Label>
        <h3 className="text-2xl font-bold tracking-tight text-white leading-tight">{e.role}</h3>
        <div className="text-sm text-slate-400 mt-1 mb-4">{e.org}</div>
        <p className="text-[14px] leading-relaxed text-slate-300">{e.desc}</p>
        <div className="flex flex-wrap gap-2 mt-5">
          {e.tags.map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
        </div>
      </Card>
    ),
  })),
];

const educationGroups: PanelDef[][] = [
  education.map((ed, i) => ({
    w: i === 0 ? 560 : 460,
    node: (
      <Card table="education" meta={ed.time} delay={i * 120}>
        <h3 className="text-xl font-bold tracking-tight text-white leading-tight">{ed.school}</h3>
        <div className="text-sm text-violet-200/80 mt-1">{ed.degree}</div>
        <p className="mt-4 text-[13.5px] text-slate-400">
          <span className="font-mono text-[11px] text-slate-500 mr-2">focus</span>
          {ed.focus}
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          {ed.items.map((it) => (
            <Tag key={it}>{it}</Tag>
          ))}
        </div>
      </Card>
    ),
  })),
  credentials.map((c) => ({
    w: 620,
    node: (
      <Card table="credentials" meta="verified" accent>
        <div className="flex items-center gap-5">
          <div className="shrink-0 w-14 h-14 rounded-xl border border-violet-300/40 bg-violet-300/10 flex items-center justify-center text-violet-200">
            <KeyRound size={22} />
          </div>
          <div>
            <div className="font-mono text-[11px] text-slate-500 mb-1">issuer = '{c.issuer}'</div>
            <div className="text-lg font-semibold text-white">{c.name}</div>
            <p className="text-[13.5px] text-slate-400 mt-1">{c.desc}</p>
          </div>
        </div>
      </Card>
    ),
  })),
];

const contactGroups: PanelDef[][] = [
  [
    {
      w: 440,
      node: (
        <Card table="contact" meta="open to work">
          <p className="text-xl font-semibold text-white leading-snug">{contact.pitch}</p>
          <a href={`mailto:${contact.email}`} className="db-btn-primary mt-6">
            <Mail size={14} /> {contact.email}
          </a>
          <div className="mt-6 divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {contact.links.map((l) => (
              <a key={l.name} href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between py-2.5 group">
                <span className="font-mono text-[12px] text-slate-500">{l.name.toLowerCase()}</span>
                <span className="text-[13px] text-slate-300 group-hover:text-violet-200 flex items-center gap-1">
                  {l.handle} <ArrowUpRight size={12} />
                </span>
              </a>
            ))}
          </div>
        </Card>
      ),
    },
    { w: 500, node: <ContactForm /> },
  ],
];

export const DB_SECTIONS: DbSection[] = [
  { id: 'about', num: '01', label: 'About', table: 'profile', query: "SELECT * FROM profile WHERE id = 1;", result: '1 row', groups: aboutGroups },
  {
    id: 'skills',
    num: '02',
    label: 'Skills',
    table: 'skills',
    query: 'SELECT name, used_for FROM skills ORDER BY category;',
    result: `${skillCategories.reduce((n, c) => n + c.skills.length, 0)} rows`,
    groups: [
      [skillCard(skillCategories[0], 0), skillCard(skillCategories[1], 1)],
      [skillCard(skillCategories[2], 2), skillCard(skillCategories[3], 3)],
    ],
  },
  { id: 'projects', num: '03', label: 'Projects', table: 'projects', query: "SELECT * FROM projects p JOIN project_features f ON f.project_id = p.id;", result: `${projects.length} rows`, groups: projectGroups },
  { id: 'experience', num: '04', label: 'Experience', table: 'experience', query: 'SELECT role, org, period FROM experience ORDER BY period DESC;', result: `${experiences.length} rows`, groups: experienceGroups },
  { id: 'education', num: '05', label: 'Education', table: 'education', query: 'SELECT * FROM education LEFT JOIN credentials USING (person_id);', result: `${education.length + credentials.length} rows`, groups: educationGroups },
  { id: 'contact', num: '06', label: 'Contact', table: 'messages', query: 'INSERT INTO messages (name, email, body) VALUES ($1, $2, $3);', result: 'ready', groups: contactGroups },
];
