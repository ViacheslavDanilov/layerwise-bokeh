#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"

# The caller may hang up during a release, and Docker's own programs die on a write to a
# closed pipe. Before the swap, a hang-up simply stops the release with nothing changed. From
# the swap on, all output goes to a log file that is shown to the caller at the end, so a
# hang-up can neither undo a good release nor skip the rollback of a failing one.
trap '' PIPE

export LC_ALL=C
image=${1-${SSH_ORIGINAL_COMMAND:-}}
deadline=${RELEASE_DEADLINE:-180}
previous=layerwise-demo:previous

# Accept a repository with an optional registry, tag, or sha256 digest.
component='[a-z0-9]+(([._]|__|-+)[a-z0-9]+)*'
tag='[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}'
repository="([a-z0-9]+([.-][a-z0-9]+)*(:[0-9]+)?/)?$component(/$component)*"
reference="^${repository}(:$tag)?(@sha256:[a-f0-9]{64})?$"
local_tag="^$component:$tag$"

say() {
    printf '%s\n' "$*" >&2 || exec >/dev/null 2>&1
}

bad_input() {
    say "$*"
    exit 2
}

if (( $# > 1 )) || [[ $image != - && ! $image =~ $reference ]]; then
    bad_input "Pass a registry image reference, or '-' to load an archive from stdin."
fi
if [[ $image == - && $# -eq 0 ]]; then
    bad_input "An archive is loaded by hand only: pass '-' as an argument. A forced command takes a registry reference."
fi
[[ $deadline =~ ^[1-9][0-9]{0,5}$ ]] || bad_input "RELEASE_DEADLINE must be positive seconds."

exec 9<.
if ! flock -w 300 9; then
    say 'Another release holds the lock.'
    exit 3
fi

current=$(docker compose config --images demo) || bad_input "Could not read the Compose image."
[[ $current =~ $local_tag && $current != "$previous" ]] \
    || bad_input "Set LAYERWISE_DEMO_IMAGE to a local name and tag distinct from $previous."
container=$(docker compose ps --status running -q demo) \
    || bad_input "Could not inspect the Compose project."
running_image=
if [[ -n $container ]]; then
    running_image=$(docker inspect -f '{{.Image}}' "$container") \
        || bad_input "Could not inspect the existing demo container."
fi

image_id() {
    docker image inspect -f '{{.Id}}' "$1"
}

current_before=$(image_id "$current" 2>/dev/null || true)
previous_before=$(image_id "$previous" 2>/dev/null || true)

restore_tag() {
    local name=$1 old_id=$2 now
    now=$(image_id "$name" 2>/dev/null || true)
    if [[ $now == "$old_id" ]]; then
        return 0
    elif [[ -n $old_id ]]; then
        docker image tag "$old_id" "$name"
    else
        docker image rm "$name" >/dev/null
    fi
}

wait_for_demo() {
    local end=$(( SECONDS + deadline )) remaining
    while (( (remaining = end - SECONDS) > 0 )); do
        if timeout "${remaining}s" docker compose exec -T demo python3 -c \
            "from urllib.request import urlopen; urlopen('http://127.0.0.1:7860/api/libraries', timeout=3)" \
            </dev/null >/dev/null 2>&1; then
            return 0
        fi
        if (( end - SECONDS >= 2 )); then
            sleep 2
        elif (( end - SECONDS == 1 )); then
            sleep 1
        fi
    done
    return 1
}

phase=loading
log=
replay() {
    [[ -n $log ]] || return 0
    if [[ $1 == out ]]; then
        cat -- "$log" 2>/dev/null >&3 || true
    else
        cat -- "$log" 2>/dev/null >&4 || true
    fi
    rm -f -- "$log"
    log=
}
finish() {
    set +e
    trap - EXIT
    trap '' HUP INT TERM
    if [[ $phase == loading ]]; then
        # Loading an archive can update a tag before rejecting the archive.
        if ! restore_tag "$current" "$current_before" ||
            ! restore_tag "$previous" "$previous_before"; then
            say 'Could not restore the local release tags.'
            exit 4
        fi
        exit 2
    fi

    say 'Release failed. Last demo log lines:'
    docker compose logs --tail 50 demo >&2 || true
    if [[ -z $running_image ]]; then
        docker compose stop demo >&2 || true
        say 'There is no previous demo image to restore.'
    elif docker image tag "$running_image" "$current" &&
        docker compose up -d --no-deps --pull never demo && wait_for_demo; then
        restore_tag "$previous" "$previous_before"
        say 'Previous image restored and answering /api/libraries.'
        replay err
        exit 1
    else
        say 'Rollback failed to restore /api/libraries.'
    fi
    replay err
    exit 4
}
trap finish EXIT
trap 'exit 2' HUP INT TERM

if [[ $image == - ]]; then
    if ! loaded=$(docker load); then
        bad_input "Could not load an image archive from stdin."
    fi
    printf '%s\n' "$loaded" || true
    loaded_ref=$(sed -n 's/^Loaded image: //p' <<< "$loaded")
    if [[ -z $loaded_ref || $loaded_ref == *$'\n'* || $loaded == *'Loaded image ID:'* ]]; then
        bad_input "The archive must contain exactly one tagged image."
    fi
    candidate=$(image_id "$loaded_ref") || bad_input "Could not inspect the loaded image."
else
    docker pull "$image" </dev/null || bad_input "Could not pull $image."
    candidate=$(image_id "$image") || bad_input "Could not inspect the pulled image."
fi

# Keep the prior image by ID, even when the archive reused the current tag.
if [[ -n $running_image && $running_image != "$candidate" ]]; then
    docker image tag "$running_image" "$previous"
fi
log=$(mktemp)
exec 3>&1 4>&2 >"$log" 2>&1
phase=swapping
docker image tag "$candidate" "$current"
if [[ -z $running_image ]]; then
    restore_tag "$previous" "$previous_before"
fi

pulled_tag=$image
case "$pulled_tag" in
    docker.io/library/*|index.docker.io/library/*|registry-1.docker.io/library/*)
        pulled_tag=${pulled_tag#*/library/}
        ;;
esac
if [[ $image != - && $pulled_tag != "$current" && $pulled_tag != "$previous" ]]; then
    docker image rm "$image" >/dev/null || say "Could not remove the pulled reference $image."
fi

docker compose up -d --no-deps --pull never demo
if ! wait_for_demo; then
    say "The demo did not answer /api/libraries within $deadline seconds."
    exit 1
fi
docker compose up -d --no-deps caddy

trap - EXIT HUP INT TERM
docker image prune -f || say 'Could not prune dangling images.'
printf 'Released %s as %s.\n' "$candidate" "$current"
replay out
