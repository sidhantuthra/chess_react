# Playable Chess (React + TypeScript)

A minimal chess app with an inline AI opponent, built with React, TypeScript, Vite, and Tailwind CSS.

## Quickstart

```bash
# from the project root
cd chess_react
npm install
npm run dev
```

Then open `http://localhost:[port]`.

## Scripts

- `npm run dev`: Start Vite dev server
- `npm run build`: Build for production
- `npm run preview`: Preview the production build locally

## Project Structure

```
chess_react/
  index.html              # App entry (includes Tailwind CDN for simplicity)
  package.json            # Scripts and dependencies
  tailwind.config.js      # Tailwind config (also supports CDN usage)
  postcss.config.js       # PostCSS config (not required when using CDN)
  tsconfig.json           # TypeScript config
  src/
    main.tsx              # React entry, mounts the app
    index.css             # Tailwind directives (used if compiling Tailwind)
    chess.tsx             # Main chess component (UI + AI)
```

## Features

- Click-to-move with legal-move highlighting
- Pawn promotion (chooser for Q/R/B/N)
- Undo and Reset
- CPU (Black) auto-plays with selectable heuristic and strength
- Basic AI heuristics: greedy/material/random