#!/bin/bash
# Vercel "Ignored Build Step" (vercel.json -> ignoreCommand).
# Exit 0 = skip this deployment, exit 1 = build it.
#
# Builds only:
#   - production (main) and pull-request previews; other branch pushes are skipped
#   - when something the website is built from changed since the last deployment.
#     Board code (device/), firmware/, services/, docs/ and Convex backend code are
#     deployed separately (or not at all), so changes there alone don't rebuild the site.

WEB_PATHS=(
  src public
  package.json package-lock.json
  next.config.ts tsconfig.json next-env.d.ts
  convex/_generated # the website imports these types
  vercel.json scripts/vercel-ignore.sh
)

echo "Branch: ${VERCEL_GIT_COMMIT_REF:-?}  env: ${VERCEL_ENV:-?}  PR: ${VERCEL_GIT_PULL_REQUEST_ID:-none}"

if [ "$VERCEL_ENV" != "production" ] && [ -z "$VERCEL_GIT_PULL_REQUEST_ID" ]; then
  echo "Skipping: branch push without a pull request (previews are only built for PRs)."
  exit 0
fi

# Compare with the last deployed commit; fall back to the previous commit.
BASE="$VERCEL_GIT_PREVIOUS_SHA"
if [ -z "$BASE" ] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  BASE="HEAD^"
fi
if ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  echo "Building: no earlier commit to compare with."
  exit 1
fi

if git diff --quiet "$BASE" HEAD -- "${WEB_PATHS[@]}"; then
  echo "Skipping: no website files changed since $BASE."
  exit 0
fi

echo "Building: website files changed since $BASE:"
git diff --name-only "$BASE" HEAD -- "${WEB_PATHS[@]}" | head -20
exit 1
