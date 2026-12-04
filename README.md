# Eijkim Maulit — Developer Portfolio

Personal portfolio website built with React, Vite, TypeScript, and TailwindCSS.

## CHRONO_DB 3D view

The default view is a 3D clock-and-database world (`src/chrono/`). Scrolling turns the clock one hour per section; the simple 2D page is still available from the "2D view" button, with `?view=2d`, and automatically for visitors who prefer reduced motion.

**Project images:** each project in `src/chrono/content.ts` has an `image` field. Put a screenshot in `public/projects/` (for example `public/projects/clio.png`) and set `image: 'projects/clio.png'`. Until then a generated cover is shown.
