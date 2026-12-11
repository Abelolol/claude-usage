#!/usr/bin/env bash
# Rebuild the usage mod for the T3 Code version you have installed.
#
#   update.sh            match the installed T3 Code app
#   update.sh 0.1.17     target a specific version instead
#
# The T3 Code checkout defaults to a `t3code` folder next to this repository.
# Override with T3_CHECKOUT=/path/to/t3code. Override the app with T3_APP=/Applications/....
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
checkout="${T3_CHECKOUT:-$here/../../t3code}"
branch="usage"
base_ref="usage-base"
export PATH="$HOME/.local/share/vite-plus/bin:$PATH"

say() { printf '\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

[ -d "$checkout/.git" ] || fail "No T3 Code checkout at $checkout. Set T3_CHECKOUT."
command -v vp >/dev/null || fail "Vite+ (vp) is not installed. See https://viteplus.dev/guide/"

# Which version to build for.
if [ $# -ge 1 ]; then
  version="$1"
else
  app="${T3_APP:-}"
  if [ -z "$app" ]; then
    for candidate in /Applications/T3\ Code*.app; do
      [ -d "$candidate" ] && app="$candidate" && break
    done
  fi
  [ -n "$app" ] || fail "Could not find T3 Code in /Applications. Pass a version or set T3_APP."
  version="$(defaults read "$app/Contents/Info.plist" CFBundleShortVersionString)"
  say "Installed: $(basename "$app") $version"
fi
tag="v${version#v}"

cd "$checkout"
[ "$(git branch --show-current)" = "$branch" ] || fail "The checkout is not on the '$branch' branch."
[ -z "$(git status --porcelain)" ] || fail "The checkout has uncommitted changes. Commit them first."

if [ "$(git rev-parse "$base_ref^{commit}")" = "$(git rev-parse -q --verify "$tag^{commit}" 2>/dev/null || true)" ]; then
  say "Already on $tag. Rebuilding only."
else
  say "Fetching $tag"
  git fetch --depth 1 origin tag "$tag" --no-tags \
    || fail "No release tag $tag. The app may be a preview build; pass a version that has a tag."

  say "Moving your changes onto $tag"
  if ! git rebase --onto "$tag" "$base_ref" "$branch"; then
    git rebase --abort
    fail "Your changes clash with $tag. Nothing was changed; your current build still works.
Ask an agent in $checkout to: rebase the '$branch' branch onto $tag (git rebase --onto $tag $base_ref $branch),
resolve the conflicts keeping the mod's behaviour, then run this script again."
  fi
  git tag -f "$base_ref" "$tag" >/dev/null
fi

say "Installing dependencies"
vp i

say "Building"
(cd apps/web && vp build)

# Keep the shareable patch in this repository in step with the checkout.
git diff "$base_ref" "$branch" > "$here/usage.patch"

say "Done. T3 Code reloads the new build by itself (or use View → Reload)."
