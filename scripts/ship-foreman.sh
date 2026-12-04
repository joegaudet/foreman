#!/usr/bin/env bash
# Ships Foreman: the release of feat/joe/foreman-v1, then the Workbench site. Run it in your
# own terminal tab (npm asks for 2FA). Copy it to ~/dev/ship-foreman.sh.
#
#   ship-foreman.sh [--dry-run]
#
#   --dry-run    show the commands, and run none of them
#
# 1. The oss-release skill merges the PR of feat/joe/foreman-v1 and releases the packages.
# 2. The PRs of feat/joe/foreman in the site repo and the Jig repo are merged (the gem, the
#    Workbench card and the link to the Foreman stories).
# 3. release-workbench.sh brings joegaudet.com up to date, with no new release.
#
# Run scripts/setup-foreman.sh one time before the first ship.
set -euo pipefail
export GH_PAGER=cat PAGER=cat

FOREMAN=${FOREMAN_DIR:-$HOME/dev/foreman}
DRY=""

while [ $# -gt 0 ]; do
  case $1 in
    --dry-run) DRY=1; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

say() { printf '\n\033[1;36m=== %s\033[0m\n' "$*"; }
# Runs a command line, or only shows it in a dry run.
run() {
  echo "+ $1"
  [ -n "$DRY" ] || bash -c "$1"
}

say "Release Foreman"
run "cd $FOREMAN && bash ~/.claude/skills/oss-release/release.sh --merge feat/joe/foreman-v1"

say "Merge the Workbench PRs"
for repo in joegaudet/joegaudet.github.io joegaudet/jig; do
  run "gh pr merge feat/joe/foreman --repo $repo --squash --delete-branch"
done

say "Update joegaudet.com"
run "bash ~/.claude/skills/release-workbench/release-workbench.sh --no-release"
