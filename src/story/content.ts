// Portfolio content for the manga story, taken from the original section components.

export const about = {
  quote: 'I build secure, database-driven systems.',
  location: 'Davao City, Philippines',
  paragraphs: [
    'I am a Computer Science student at Mapúa Malayan Colleges Mindanao (MMCM). I build robust, secure, and highly structured software systems. I started with client-side apps in Java and C#, which grew into a passion for back-end efficiency, relational modeling, and database management systems.',
    'My focus is backend data architecture: secure entity-relationship design, optimized queries, and strict data security. I apply defense-in-depth principles to relational database administration, preventing logical access exploits and studying access control patterns.',
    'Right now my training covers modern database architectures, query performance, secure database administration, and application development with Java (JavaFX), C# (.NET MAUI), and SQL engines.',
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

export const projects = [
  {
    name: 'Civixia',
    type: 'E-Barangay Document Request Management System',
    badge: 'Academic Capstone',
    status: 'Capstone — Completed',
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
    github: 'https://github.com/eaua008/CIVIXIA-A-BARANGAYDOCUSYSTEM',
    sfx: 'ドン',
  },
  {
    name: 'Nexus Inventory Engine',
    type: 'Terminal Inventory Management Tool',
    badge: 'Console Utility',
    status: 'Completed',
    desc: 'An interactive keyboard-driven console tool to manage product parameters, stock limits, and secure categorical data states.',
    problem: 'Maintaining fast state arrays and file synchronization without graphical buffers or a database engine.',
    role: 'Solo Developer & Creator',
    tech: ['C++', 'ANSI Sequences', 'Standard Template Library', 'File Stream I/O'],
    features: [
      'Custom keyboard pollers to navigate lists without blocking terminal buffers.',
      'Clean ANSI terminal tables to visualize real-time inventory records.',
      'Structured file streams with validation checks to prevent data corruption.',
    ],
    github: 'https://github.com/eaua008/NEXUS-INVENTORT-MANAGEMENT-SYSTEM',
    sfx: 'ガッ',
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
