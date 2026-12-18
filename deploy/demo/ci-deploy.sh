#!/usr/bin/env bash
# The forced command of the deploy key that GitHub Actions uses (see
# docs/how-to/set-up-the-server.md, "Automatic deploy"). The image to release arrives as the SSH
# command, in SSH_ORIGINAL_COMMAND. Only this repository's demo image, named by digest, is
# accepted: a leaked key can re-release what the repository's CI built and nothing else. Locking,
# pulling, the health check and the rollback are release.sh's.
set -euo pipefail
cd -- "$(dirname -- "$0")"
export LC_ALL=C

repository=ghcr.io/viacheslavdanilov/layerwise-demo
reference="^${repository//./\\.}@sha256:[a-f0-9]{64}\$"
image=${SSH_ORIGINAL_COMMAND-}

if (( $# > 0 )) || [[ ! $image =~ $reference ]]; then
    printf '%s\n' "Pass ${repository}@sha256:<64 hex digits> as the command." >&2
    exit 2
fi
exec ./release.sh "$image"
