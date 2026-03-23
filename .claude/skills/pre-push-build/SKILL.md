---
name: pre-push-build
description: Run a local production build before pushing commits to origin. Use when the user asks to push a branch, publish commits to origin, or prepare a commit for remote push. Always run `npm run build` before `git push origin ...`; if the build fails, stop and report or fix the failure instead of pushing.
---

# Pre-push build gate

Use this skill for any request that ends with pushing commits from this repo to `origin`.

## Required workflow

1. Confirm the current branch when needed with `git branch --show-current`.
2. Run `npm run build` from the repo root before any `git push origin ...` command.
3. If the build fails, do not push. Surface the failure and fix it if that is part of the task.
4. Push only after the build succeeds.

## Constraints

- Do not skip the build because the change looks small.
- Do not push with known build failures.
- If the user asks to push immediately, explain that this repo requires a successful local build first.

## Command pattern

```bash
npm run build
git push origin "$(git branch --show-current)"
```

If the user specifies a different remote branch or refspec, keep the same rule: build first, push second.
