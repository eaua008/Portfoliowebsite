import civixiaImage from '../assets/projects/civixia.jpg';
import nexusImage from '../assets/projects/nexus.jpg';
// Portfolio content, taken from the original section components.

export const about = {
  quote: 'I build secure, database-driven systems.',
  location: 'Davao City, Philippines',
  paragraphs: [
    'I am a Computer Science student currently enrolled at Mapúa Malayan Colleges Mindanao (MMCM). I build robust, secure, and highly structured software systems. My entry into programming began with developing client-side applications in Java and C#, which quickly evolved into a passion for back-end efficiency, structured relational modeling, and database management systems.',
    'Rather than standard superficial interfaces, my focus centers on backend data architectures: designing secure entity-relationship structures, programming optimized queries, and enforcing strict data security frameworks. I specialize in applying defense-in-depth principles to relational database administration, preventing logical access exploits, and studying access control patterns.',
    "Currently, my studies and technical training emphasize modern database architectures, query performance optimizations, secure database administration, and application development using robust languages like Java (JavaFX), C# (.NET MAUI), and SQL engines. As the President of our university's computer science Pixel Club, I am committed to standardizing scalable architecture and secure development methodologies among aspiring student engineers.",
  ],
  highlights: [
    {
      title: 'Academic Path',
      desc: 'Computer Science student at Mapúa Malayan Colleges Mindanao (MMCM) focusing on database architectures and secure systems.',
    },
    {
      title: 'Database Administration & Security',
      desc: 'Secure entity-relationship design, Row-Level Security (RLS), access controls, and database administration.',
    },
  ],
  direction: 'Database Administration / Security',
};

export const skillCategories = [
  {
    title: 'Programming Languages',
    kana: '言語',
    skills: [
      { name: 'Java', desc: 'Object-oriented design, JavaFX desktop apps, and municipal database system modules.' },
      { name: 'C#', desc: 'Cross-platform development with .NET MAUI, diagnostic components, and backend handlers.' },
      { name: 'C++', desc: 'Systems programming, file streams, memory safeguards, and console inventory engines.' },
      { name: 'JavaScript', desc: 'Frontend interfaces, React state, and client-side form logic.' },
    ],
  },
  {
    title: 'Databases',
    kana: 'データ',
    skills: [
      { name: 'SQL', desc: 'Relational design, query structuring, transactional integrity, and key constraints.' },
      { name: 'SQLite', desc: 'Embedded serverless databases in local applications and session management.' },
      { name: 'PostgreSQL', desc: 'Schema modeling, active research in Row-Level Security (RLS), and database audits.' },
      { name: 'MySQL', desc: 'Entity mapping, query performance optimization, and basic procedures.' },
    ],
  },
  {
    title: 'Frameworks & Tech',
    kana: '技術',
    skills: [
      { name: '.NET MAUI', desc: 'Cross-platform app layouts and notification integrations.' },
      { name: 'JavaFX', desc: 'MVC architecture for secure desktop dashboards and admin grids.' },
      { name: 'Firebase', desc: 'Cloud sync, push notifications, and secure client-side logins.' },
      { name: 'HTML & CSS', desc: 'Semantic markup, fluid layouts, and utility styling with Tailwind.' },
    ],
  },
  {
    title: 'Developer Tools',
    kana: '道具',
    skills: [
      { name: 'Git & GitHub', desc: 'Branching, code review workflows, and version control.' },
      { name: 'Linux CLI', desc: 'Shell operations, standard commands, and permissions administration.' },
    ],
  },
];

export type Project = {
  id: string;
  name: string;
  type: string;
  badge: string;
  status: string;
  scope: string;
  desc: string;
  problem: string;
  role: string;
  tech: string[];
  features: string[];
  /** Imported screenshot URL (see src/assets/projects/). Leave null to show the generated cover. */
  image: string | null;
  /**
   * Extra photos shown in the "See more" gallery. Import each screenshot from src/assets/projects/
   * and list it here; empty slots show a placeholder frame until you add one.
   */
  gallery: { src: string; caption: string }[];
  /** Short status line drawn on the generated cover. */
  screen: string;
  /** A few schema lines drawn on the generated cover. */
  schema: string[];
};

// Newest first, as on the live site.
export const projects: Project[] = [
  {
    id: 'fortress',
    name: 'Fortress',
    type: 'Plan-to-Production Software Build Method',
    badge: 'Developer Toolkit',
    status: 'In Use',
    scope: 'Personal build method',
    desc: 'A personal toolkit that takes a system from rough idea to secured release in gated phases: plan it, design the architecture and screens, build it, map it, and attack it before shipping.',
    problem:
      'Projects drift between the plan, the design and the code, and security gets checked last, if at all. Fortress puts a pass/fail gate on every phase and a security audit in front of every release.',
    role: 'Creator',
    tech: ['Claude Code Skills', 'Python', 'Markdown', 'Security Auditing', 'System Architecture'],
    features: [
      'Warroom spars over a rough idea and turns it into modules, a roadmap and phases, logging every argument.',
      'Architecture, designer and engineer stages plan the request flow through seven security walls, spec every screen, then build phase by phase with a gate after each.',
      'Atlas keeps a living map of every screen, endpoint and table; Siege runs a sandboxed attack-prove-patch audit before each release.',
    ],
    image: null,
    gallery: [],
    screen: 'GATE PHASE_02 // RELEASE_CHECK READY',
    schema: ['warroom -> archi -> design -> build', 'fortress.py gate == PASS', 'release-check after siege audit'],
  },
  {
    id: 'clio',
    name: 'Clio',
    type: 'Literature Matching System for Capstone & Thesis Topics',
    badge: 'Web Application',
    status: 'Completed',
    scope: 'Capstone & thesis students',
    desc: 'A web app where a student enters a project title, abstract and keywords, and Clio finds the closest existing papers and GitHub repositories, each with a similarity score.',
    problem:
      'Students have no quick way to check whether a capstone or thesis topic has already been done. Clio ranks related work and lets the student label each match and note how their project differs.',
    role: 'Solo Developer & System Architect',
    tech: ['Python', 'Flask', 'JavaScript', 'Supabase', 'PostgreSQL', 'Row-Level Security', 'TF-IDF'],
    features: [
      'Matching engine that cleans, stems and TF-IDF-weights titles, abstracts and keywords, then ranks studies as High, Medium or Low similarity.',
      'Students label each match (Duplicate, Similar, Related background, Not relevant) and record how their project differs.',
      'Supabase Auth with Row-Level Security so users only see their own projects, plus a SQL version of the matcher for the static GitHub Pages build.',
    ],
    image: null,
    gallery: [],
    screen: '91 STUDIES SEEDED // MATCHER READY',
    schema: ['public.projects [RLS: owner only]', 'tfidf_cosine >= 50 -> HIGH', 'fallback: match_studies() in SQL'],
  },
  {
    id: 'akeso',
    name: 'Akeso',
    type: 'Academic Medical Reference Platform',
    badge: 'Desktop Platform',
    status: 'Active Development',
    scope: 'Medical students',
    desc: 'A desktop study and reference platform for medical students: diseases, symptoms, medicines and body systems in one place, with study tools and a moderated space to discuss clinical cases.',
    problem:
      'Medical students jump between scattered references, flashcard apps and group chats, and case discussions risk exposing real patient information. Akeso brings these together and blocks patient identifiers before they can be posted.',
    role: 'Solo Developer & System Architect',
    tech: ['Python', 'PySide6', 'Supabase', 'PostgreSQL', 'Row-Level Security', 'PyInstaller'],
    features: [
      'Symptom correlation engine, drug interaction checker and an interactive body explorer over a curated disease, symptom and medicine reference.',
      'Study hub with SM-2 spaced-repetition flashcards, synced notebooks and study groups.',
      'Clinical case exchange with a patient-information guard enforced in the database, so a modified client cannot bypass it.',
    ],
    image: null,
    gallery: [],
    screen: 'SUPABASE reference_library SYNCED // RLS: ON',
    schema: ['public.exchange_posts [RLS: enabled]', 'ex_phi_check(title, body) == PASS', 'srs/sm2.py daily review ready'],
  },
  {
    id: 'nexus',
    name: 'Nexus Inventory Engine',
    type: 'Terminal Inventory Management Tool',
    badge: 'Console Utility',
    status: 'Completed',
    scope: 'Console utility',
    desc: 'An interactive keyboard-driven console tool built to manage product parameters, stock limits, and secure categorical data states.',
    problem: 'Maintaining quick state arrays and file synchronization without standard graphical buffers or database engines.',
    role: 'Solo Developer & Creator',
    tech: ['C++', 'ANSI Sequences', 'Standard Template Library', 'File Stream I/O'],
    features: [
      'Custom keyboard pollers to navigate lists without blocking terminal buffers.',
      'Clean ANSI terminal tables to visualize real-time inventory records.',
      'Structured file streams with validation checks to prevent data corruption.',
    ],
    image: nexusImage,
    gallery: [],
    screen: 'NEXUS_INIT // CACHE_LOADED // STREAM_STABLE',
    schema: ['buffer: non-blocking keystroke tracking', 'i/o streams: prevent text overrides', 'display: non-destructive ANSI matrices'],
  },
  {
    id: 'civixia',
    name: 'Civixia',
    type: 'E-Barangay Document Request Management System',
    badge: 'Academic Capstone',
    status: 'Capstone — Completed',
    scope: 'Barangay Pequeño, Davao City',
    desc: 'A desktop system built for Barangay Pequeño, Davao City that replaces manual, paper-based document requests with a searchable, auditable digital workflow.',
    problem:
      'Paper-based barangay requests had no searchable records and no audit trail, so they were easy to lose, duplicate, or falsify. This system replaces that with a logged, role-based digital process.',
    role: 'Lead Developer & System Architect',
    tech: ['Java', 'JavaFX', 'SQLite', 'MVC Pattern', 'Audit Log Records'],
    features: [
      'Role-based access control with a Super Admin layer, separating citizen self-service from staff approval workflows.',
      'Barcode generation and CSV import/export for fast document tracking and record-keeping.',
      'Soft-delete archiving with a full audit log, so no resident record can be lost or altered without a trace.',
    ],
    image: civixiaImage,
    gallery: [],
    screen: 'SQLITE civixia_residents // AUDIT_LOG ON',
    schema: ['civixia_residents [PK: res_id]', "auth_clearance == 'ADMIN'", 'soft_delete_trigger() active'],
  },
];

export const experiences = [
  {
    time: '2025',
    role: 'Lead Developer & Database Architect',
    org: 'Civixia Software Architectures',
    kind: 'Academic development',
    desc: 'Formulated entity-relationship models, schema check constraints, and secure access paths for academic capstones. Managed transactional flowcharts and parameterized statements to prevent query injection.',
    tags: ['Schema Design', 'Data Flowcharts', 'Query Security'],
  },
  {
    time: '2024 — 2025',
    role: 'Pixel Club President',
    org: 'STI Colleges General Santos City Inc.',
    kind: 'Leadership',
    desc: "Elected as lead representative to coordinate the students' creatives club and run basic relational workshops for incoming students.",
    tags: ['Student Leadership'],
  },
];

export const education = [
  {
    school: 'Mapúa Malayan Colleges Mindanao (MMCM)',
    degree: 'Bachelor of Science in Computer Science',
    time: '2025 — Present (incoming 2nd year)',
    focus: 'Database Management Systems, Software Engineering, and Systems Security',
    items: [
      'Data Structures and Algorithms',
      'Relational Database Administration & Security',
      'Object-Oriented Programming (Java/C#)',
      'Systems Programming (C++)',
      'Discrete Structures',
    ],
  },
  {
    school: 'STI Colleges General Santos Inc.',
    degree: 'Senior High School, Mobile App and Web Development strand',
    time: '2023 — 2025',
    focus: 'Foundational software development, electronics, and algorithms',
    items: ['Java', 'HTML', 'CSS', 'Android Studio', 'C#', '.NET MAUI', 'SQLite'],
  },
];

export const credentials = [
  {
    issuer: 'Microsoft',
    name: 'Microsoft Office Specialist: Excel Associate',
    desc: 'Practical competence in structured worksheets, table indexing, logical formulas, and data auditing.',
  },
];

export const contact = {
  pitch:
    "Have an internship opportunity, project collaboration, or technical question? Drop me a message and let's build secure systems together.",
  email: 'eaua008@gmail.com',
  links: [
    { name: 'LinkedIn', url: 'https://www.linkedin.com/in/eijkim-maulit-334306373/', handle: 'Eijkim Maulit' },
    { name: 'GitHub', url: 'https://github.com/eaua008', handle: 'eaua008' },
    { name: 'Facebook', url: 'https://www.facebook.com/eaua008/', handle: 'Eijkim Maulit' },
    { name: 'Instagram', url: 'https://www.instagram.com/eaua008/', handle: 'eaua008' },
  ],
  formEndpoint: 'https://formspree.io/f/mkodwoqb',
};

export const hero = {
  name: 'Eijkim Maulit',
  tag: 'Software engineer in training',
  focus: 'Databases & Security',
  role: 'Software Developer',
  sub: 'Computer Science Student',
  pitch:
    'I build database-driven applications and software systems with a growing focus on database administration and database security.',
  detail:
    'My work includes desktop applications, cross-platform systems, relational database design, and software projects built with Java, C#, .NET MAUI, JavaFX, and SQL.',
};

/** The seven hours of the clock, one per section. */
export const hours = [
  { id: 'hero', numeral: 'I', label: 'Origin' },
  { id: 'about', numeral: 'II', label: 'About' },
  { id: 'skills', numeral: 'III', label: 'Skills' },
  { id: 'projects', numeral: 'IV', label: 'Projects' },
  { id: 'experience', numeral: 'V', label: 'Experience' },
  { id: 'education', numeral: 'VI', label: 'Education' },
  { id: 'contact', numeral: 'VII', label: 'Contact' },
] as const;

/** Short, stable pseudo commit hash for decorative labels. */
export function commitHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}
