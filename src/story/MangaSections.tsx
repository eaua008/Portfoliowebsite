import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Github, Mail, Send } from 'lucide-react';
import { about, contact, credentials, education, experiences, projects, skillCategories } from './content';

/* ------------------------------------------------------------------ */
/* Manga primitives                                                      */
/* ------------------------------------------------------------------ */

type Tone = 'paper' | 'ink' | 'accent';

/** A manga panel: thick ink border, hard offset shadow. It slams in when its stop becomes active. */
export function Panel({
  tone = 'paper',
  tilt = 0,
  delay = 0,
  className = '',
  children,
  tone2,
}: {
  tone?: Tone;
  tilt?: number;
  delay?: number;
  className?: string;
  children: ReactNode;
  tone2?: 'halftone' | 'lines' | 'none';
}) {
  return (
    <div
      className={`manga-panel manga-${tone} ${tone2 ? `manga-fx-${tone2}` : ''} ${className}`}
      style={{ ['--tilt' as string]: `${tilt}deg`, transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

/** Speech bubble with a tail. */
export function Bubble({ children, className = '', side = 'left' }: { children: ReactNode; className?: string; side?: 'left' | 'right' }) {
  return <div className={`manga-bubble manga-bubble-${side} ${className}`}>{children}</div>;
}

function Caption({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`manga-caption ${className}`}>{children}</div>;
}

function Sfx({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div aria-hidden="true" className={`manga-sfx pointer-events-none select-none ${className}`}>
      {children}
    </div>
  );
}

function Chip({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <span
      className={`inline-block px-2 py-1 font-mono text-[10px] uppercase tracking-wider border-2 ${
        dark ? 'border-white text-white' : 'border-anime-black text-anime-black'
      }`}
    >
      {children}
    </span>
  );
}


/* ------------------------------------------------------------------ */
/* Sections as groups of panels placed in the 3D world                   */
/* ------------------------------------------------------------------ */

export interface PanelDef {
  /** width in CSS px on desktop (phones use the phone width) */
  w: number;
  node: ReactNode;
}

export interface StorySection {
  id: string;
  ep: string;
  title: string;
  kana: string;
  sfx: string;
  /** each group is shown together at one camera stop on desktop; phones get one panel per stop */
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
    'w-full bg-transparent border-2 border-anime-black px-3 py-2.5 text-sm text-anime-black placeholder:text-anime-black/40 focus:outline-none focus:bg-celestial-cyan/30';

  return (
    <Panel tone="paper" tilt={0.8} delay={140} className="p-6 md:p-8" tone2="halftone">
      <Caption className="mb-5">Send a message</Caption>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-widest text-anime-black/70">Name *</span>
          <input className={field} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jane Doe" autoComplete="name" required />
        </label>
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-widest text-anime-black/70">Email *</span>
          <input type="email" className={field} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jane@example.com" autoComplete="email" required />
        </label>
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-widest text-anime-black/70">Subject</span>
          <input className={field} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Internship / collaboration" />
        </label>
        <label className="block">
          <span className="font-mono text-[10px] uppercase tracking-widest text-anime-black/70">Message *</span>
          <textarea className={`${field} min-h-[110px] resize-none`} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell me about it..." required />
        </label>
        <button
          type="submit"
          disabled={status === 'sending'}
          className="manga-btn inline-flex items-center gap-2 px-6 py-3.5 bg-anime-black text-white text-xs font-black uppercase tracking-widest disabled:opacity-60"
        >
          <Send size={14} /> {status === 'sending' ? 'Sending...' : 'Send message'}
        </button>
        {status === 'success' && <Bubble className="text-sm">Message delivered! I'll get back to you soon.</Bubble>}
        {status === 'error' && <p className="text-sm font-bold text-red-600">Something went wrong. Please email me directly.</p>}
      </form>
    </Panel>
  );
}

const aboutGroups: PanelDef[][] = [
  [
    {
      w: 420,
      node: (
        <Panel tone="ink" tilt={-1.2} className="p-7 flex flex-col gap-6" tone2="lines">
          <Caption>{about.location}</Caption>
          <Bubble className="text-2xl">{about.quote}</Bubble>
          <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-celestial-cyan">Path // {about.direction}</div>
        </Panel>
      ),
    },
    {
      w: 600,
      node: (
        <Panel tone="paper" tilt={0.8} delay={120} className="p-7" tone2="halftone">
          <Caption className="mb-4">Narration</Caption>
          <div className="space-y-4 text-[15px] leading-relaxed text-anime-black">
            {about.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </Panel>
      ),
    },
  ],
  about.highlights.map((h, i) => ({
    w: 460,
    node: (
      <Panel tone={i === 0 ? 'paper' : 'accent'} tilt={i === 0 ? 1 : -0.8} delay={i * 100} className="p-7 relative overflow-hidden">
        <div className="font-black uppercase text-xl tracking-tight text-anime-black mb-2">{h.title}</div>
        <p className="text-[15px] leading-relaxed text-anime-black/80">{h.desc}</p>
        <Sfx className="absolute -right-2 -bottom-6 text-7xl text-anime-black/10">{i === 0 ? '学' : '守'}</Sfx>
      </Panel>
    ),
  })),
];

const skillPanel = (cat: (typeof skillCategories)[number], i: number): PanelDef => {
  const dark = i % 3 === 0;
  return {
    w: 500,
    node: (
      <Panel tone={dark ? 'ink' : 'paper'} tilt={i % 2 === 0 ? -0.9 : 0.9} delay={(i % 2) * 100} className="p-7 relative overflow-hidden" tone2={dark ? 'lines' : undefined}>
        <div className="flex items-baseline justify-between gap-3 mb-5">
          <div>
            <div className={`font-mono text-[10px] tracking-[0.3em] ${dark ? 'text-celestial-cyan' : 'text-anime-black/50'}`}>SKILL SET 0{i + 1}</div>
            <h3 className={`font-black uppercase text-2xl tracking-tight ${dark ? 'text-white' : 'text-anime-black'}`}>{cat.title}</h3>
          </div>
          <span className={`font-black text-3xl ${dark ? 'text-white/20' : 'text-anime-black/15'}`}>{cat.kana}</span>
        </div>
        <ul className="space-y-3">
          {cat.skills.map((s) => (
            <li key={s.name} className="grid grid-cols-[110px_1fr] gap-3 items-start">
              <span className={`font-black uppercase text-sm px-2 py-1 text-center ${dark ? 'bg-white text-anime-black' : 'bg-anime-black text-white'}`}>{s.name}</span>
              <span className={`text-[13px] leading-snug ${dark ? 'text-slate-300' : 'text-anime-black/75'}`}>{s.desc}</span>
            </li>
          ))}
        </ul>
      </Panel>
    ),
  };
};

const projectGroups: PanelDef[][] = projects.map((p, i) => [
  {
    w: 580,
    node: (
      <Panel tone="paper" tilt={i % 2 ? 0.8 : -0.8} className="p-7 relative overflow-hidden" tone2="halftone">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Chip>CH.0{i + 1}</Chip>
          <Chip>{p.badge}</Chip>
        </div>
        <h3 className="font-black uppercase tracking-tighter text-5xl leading-[0.9] text-anime-black">{p.name}</h3>
        <div className="font-mono text-[11px] uppercase tracking-widest text-anime-black/60 mt-2">{p.type}</div>
        <Bubble className="mt-6 text-base" side="right">
          {p.desc}
        </Bubble>
        <div className="grid grid-cols-2 gap-4 mt-6 text-sm">
          <div>
            <Caption className="mb-2">The problem</Caption>
            <p className="text-anime-black/80 leading-relaxed">{p.problem}</p>
          </div>
          <div>
            <Caption className="mb-2">My role</Caption>
            <p className="font-bold text-anime-black">{p.role}</p>
            <p className="text-anime-black/60 text-xs mt-1">{p.status}</p>
          </div>
        </div>
        <Sfx className="absolute right-3 top-2 text-8xl text-anime-black/10 [writing-mode:vertical-rl]">{p.sfx}</Sfx>
      </Panel>
    ),
  },
  {
    w: 440,
    node: (
      <Panel tone="ink" tilt={i % 2 ? -1 : 1} delay={140} className="p-7 flex flex-col" tone2="lines">
        <Caption className="mb-4">Special moves</Caption>
        <ul className="space-y-4">
          {p.features.map((f, j) => (
            <li key={j} className="flex gap-3 text-sm leading-relaxed text-slate-200">
              <span className="font-black text-celestial-cyan">0{j + 1}</span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2 mt-6">
          {p.tech.map((t) => (
            <Chip key={t} dark>
              {t}
            </Chip>
          ))}
        </div>
        <a
          href={p.github}
          target="_blank"
          rel="noopener noreferrer"
          className="manga-btn mt-6 self-start inline-flex items-center gap-2 px-5 py-3 bg-white text-anime-black text-xs font-black uppercase tracking-widest"
        >
          <Github size={14} /> View code <ArrowUpRight size={14} />
        </a>
      </Panel>
    ),
  },
]);

const experienceGroups: PanelDef[][] = [
  experiences.map((e, i) => ({
    w: 480,
    node: (
      <Panel tone={i === 0 ? 'paper' : 'accent'} tilt={i === 0 ? -1.2 : 1.2} delay={i * 140} className="p-7 relative overflow-hidden">
        <div className="absolute top-0 right-0 bg-anime-black text-white font-black text-lg px-4 py-2">{e.time}</div>
        <Caption className="mb-4">{e.kind}</Caption>
        <h3 className="font-black uppercase text-3xl tracking-tight leading-none text-anime-black pr-20">{e.role}</h3>
        <div className="font-mono text-[11px] uppercase tracking-widest text-anime-black/60 mt-2 mb-4">{e.org}</div>
        <p className="text-sm leading-relaxed text-anime-black/80">{e.desc}</p>
        <div className="flex flex-wrap gap-2 mt-5">
          {e.tags.map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
        </div>
        <Sfx className="absolute -left-2 -bottom-8 text-8xl text-anime-black/[0.07]">{i === 0 ? '修' : '導'}</Sfx>
      </Panel>
    ),
  })),
];

const educationGroups: PanelDef[][] = [
  education.map((ed, i) => ({
    w: i === 0 ? 560 : 460,
    node: (
      <Panel tone={i === 0 ? 'paper' : 'ink'} tilt={i === 0 ? 0.8 : -0.8} delay={i * 120} className="p-7" tone2={i === 0 ? 'halftone' : 'lines'}>
        <div className={`font-mono text-[10px] tracking-[0.3em] uppercase ${i === 0 ? 'text-anime-black/50' : 'text-celestial-cyan'}`}>{ed.time}</div>
        <h3 className={`font-black uppercase text-2xl tracking-tight leading-none mt-2 ${i === 0 ? 'text-anime-black' : 'text-white'}`}>{ed.school}</h3>
        <div className={`mt-2 text-sm font-semibold ${i === 0 ? 'text-anime-black/80' : 'text-slate-300'}`}>{ed.degree}</div>
        <p className={`mt-4 text-sm ${i === 0 ? 'text-anime-black/70' : 'text-slate-400'}`}>
          <span className="font-bold">Focus:</span> {ed.focus}
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          {ed.items.map((it) => (
            <Chip key={it} dark={i !== 0}>
              {it}
            </Chip>
          ))}
        </div>
      </Panel>
    ),
  })),
  credentials.map((c) => ({
    w: 620,
    node: (
      <Panel tone="accent" tilt={-0.6} className="p-7 flex items-center gap-5">
        <div className="shrink-0 w-16 h-16 border-4 border-anime-black rounded-full flex items-center justify-center font-black text-2xl text-anime-black">証</div>
        <div>
          <Caption className="mb-2">Certification unlocked · {c.issuer}</Caption>
          <div className="font-black uppercase text-xl text-anime-black">{c.name}</div>
          <p className="text-sm text-anime-black/75 mt-1">{c.desc}</p>
        </div>
      </Panel>
    ),
  })),
];

const contactGroups: PanelDef[][] = [
  [
    {
      w: 440,
      node: (
        <Panel tone="ink" tilt={-1} className="p-7 flex flex-col" tone2="lines">
          <Bubble className="text-lg">{contact.pitch}</Bubble>
          <a
            href={`mailto:${contact.email}`}
            className="manga-btn mt-8 inline-flex items-center gap-2 self-start px-5 py-3 bg-white text-anime-black text-xs font-black uppercase tracking-widest"
          >
            <Mail size={14} /> {contact.email}
          </a>
          <ul className="mt-8 grid grid-cols-2 gap-2">
            {contact.links.map((l) => (
              <li key={l.name}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="block border-2 border-white/80 px-3 py-2 hover:bg-white hover:text-anime-black transition-colors">
                  <span className="block font-mono text-[9px] uppercase tracking-widest text-celestial-cyan">{l.name}</span>
                  <span className="block text-xs truncate">{l.handle}</span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      ),
    },
    { w: 500, node: <ContactForm /> },
  ],
];

export const STORY_SECTIONS: StorySection[] = [
  { id: 'about', ep: '01', title: 'Origin', kana: 'オリジン', sfx: 'ドン', groups: aboutGroups },
  {
    id: 'skills',
    ep: '02',
    title: 'Arsenal',
    kana: 'アーセナル',
    sfx: 'ゴゴゴ',
    groups: [
      [skillPanel(skillCategories[0], 0), skillPanel(skillCategories[1], 1)],
      [skillPanel(skillCategories[2], 2), skillPanel(skillCategories[3], 3)],
    ],
  },
  { id: 'projects', ep: '03', title: 'Battles', kana: 'バトル', sfx: 'ドドド', groups: projectGroups },
  { id: 'experience', ep: '04', title: 'Training Arc', kana: 'トレーニング', sfx: 'バン', groups: experienceGroups },
  { id: 'education', ep: '05', title: 'Academy', kana: 'アカデミー', sfx: 'キラ', groups: educationGroups },
  { id: 'contact', ep: '06', title: 'Next Episode', kana: 'つづく', sfx: 'ザッ', groups: contactGroups },
];
