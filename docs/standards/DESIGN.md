# Design standard: claude-skills-library

Authority: `docs/DESIGN.md`. This page adds only how to check it.

- `docs/index.html` and `docs/CATALOG.md` are generated. Change the generator, not the output.
- Check the site at a phone width and a desktop width.
- Motion respects `prefers-reduced-motion`.
- Visual check command: `python3 scripts/generate_site.py --check`, then open `docs/index.html`.
