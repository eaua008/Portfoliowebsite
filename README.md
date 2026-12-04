# Eijkim Maulit — Developer Portfolio

Personal portfolio website built with React, Vite, TypeScript, and TailwindCSS.

## CHRONO_DB 3D view

The default view is a 3D clock-and-database world (`src/chrono/`). Scrolling turns the clock one hour per section; the simple 2D page is still available from the "2D view" button, with `?view=2d`, and automatically for visitors who prefer reduced motion.

**Project images:** put a screenshot in `src/assets/projects/` (for example `clio.png`), import it at the top of `src/chrono/content.ts` and set that project's `image` field to it. Projects without an image show a generated cover.
