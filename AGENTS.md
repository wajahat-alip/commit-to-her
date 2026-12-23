# Project Rules — Commit to Her (`d:\Project her`)

## Automatic Git Commit & Push
- Remote repository: `https://github.com/wajahat-alip/commit-to-her.git`
- Default branch: `main`
- **Mandatory workflow:** Whenever any new code is written or existing files are modified in this project, automatically:
  1. Stage the changes (`git add -A`)
  2. Commit with a clear, concise commit message describing the change (`git commit -m "..."`)
  3. Push to `origin main` (`git push origin main`)
- Never commit `node_modules/`, `dist/`, local `.env` files, or Blender temporary render frames.
