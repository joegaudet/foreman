#!/usr/bin/env bash
# Sets up npm for the first release of Foreman. Run it one time, in your own terminal tab
# (npm asks for 2FA). Safe to run again: each step skips the work that is already done.
#
#   scripts/setup-foreman.sh [--dry-run] [--workflow <file>]
#
#   --dry-run    show the commands, and run none of them
#   --workflow   the GitHub workflow file that publishes (default: release.yml)
#
# 1. Make sure that you are logged in to npm and that the npm org `foreman-ts` exists. npm has
#    no command that makes an org, so the script stops and gives you the page to do it.
# 2. For each public package in packages/, add a trusted publisher: GitHub Actions in
#    joegaudet/foreman, with the workflow file. npm cannot trust a package that is not on npm
#    yet. The oss-release skill publishes such a package from your machine and then trusts it,
#    so this step is only for a package that it did not trust.
# 3. Show the pages for the trusted publishers of the gems and of the PyPI package, and the
#    settings of the repository that the release and the site need.
#
# This script does not publish, tag or merge.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
REPO=joegaudet/foreman
ORG=foreman-ts
WORKFLOW=release.yml
# The environment of the PyPI job in release.yml.
PYPI_ENVIRONMENT=pypi
DRY=""

while [ $# -gt 0 ]; do
  case $1 in
    --dry-run) DRY=1; shift ;;
    --workflow) WORKFLOW=$2; shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

say() { printf '\n\033[1;36m=== %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
# Runs a command, or only shows it in a dry run.
run() {
  echo "+ $*"
  [ -n "$DRY" ] || "$@"
}

# The names of the public packages, from packages/*/package.json.
packages() {
  node -e '
    const { readdirSync, readFileSync, existsSync } = require("node:fs")
    const dir = process.argv[1]
    const names = readdirSync(dir)
      .map(name => `${dir}/${name}/package.json`)
      .filter(file => existsSync(file))
      .map(file => JSON.parse(readFileSync(file, "utf8")))
      .filter(pkg => pkg.private !== true)
      .map(pkg => pkg.name)
      .sort()
    console.log(names.join("\n"))
  ' "$ROOT/packages"
}

say "npm login and the org $ORG"
run npm whoami
if [ -z "$DRY" ]; then
  npm org ls "$ORG" >/dev/null 2>&1 ||
    die "the npm org $ORG does not exist. Make it at https://www.npmjs.com/org/create, then run this script again."
else
  echo "+ npm org ls $ORG"
fi

say "Trusted publishing on npm ($REPO, .github/workflows/$WORKFLOW)"
for name in $(packages); do
  if [ -z "$DRY" ] && ! npm view "$name" name >/dev/null 2>&1; then
    echo "- $name is not on npm yet. Run this script again after the first release."
    continue
  fi
  # Not piped: npm asks for 2FA on the TTY. E409 means that the package is already trusted.
  run npx -y npm@latest trust github "$name" --repo "$REPO" --file "$WORKFLOW" --allow-publish --yes ||
    echo "- npm trust failed for $name (E409 above means that it is already trusted)"
done

say "Trusted publishing for the gems and the PyPI package"
echo "- foreman-harness: https://rubygems.org/profile/oidc/pending_trusted_publishers"
echo "- foreman-rails:   https://rubygems.org/profile/oidc/pending_trusted_publishers"
echo "- foreman-fastapi: https://pypi.org/manage/account/publishing/ (environment $PYPI_ENVIRONMENT)"
echo "Use the repository $REPO and the workflow $WORKFLOW on each page."
echo "For the first push of a gem through a pending publisher, set the repository variable"
echo "RUBYGEMS_OWNER_ID to the ID of your RubyGems account:"
echo "  gh variable set RUBYGEMS_OWNER_ID --repo $REPO --body <id>"

say "The site"
echo "- Set the Pages source to GitHub Actions: https://github.com/$REPO/settings/pages"
