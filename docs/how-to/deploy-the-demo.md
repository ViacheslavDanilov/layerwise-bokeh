---
type: how-to
status: active
tags: [how-to, demo, deployment]
---

# Deploy the demo as a container

Build and test the CPU demo locally, then run the same image on one server. The image holds
the project page at `/`, the viewer at `/demo` and the API under `/api`, so a single machine
and a single address carry the whole site. It holds code only: the demo library is a folder
that you mount into the container.
Run the local commands from the repository root in Bash. You need Docker, Python 3, Git,
curl, jq, and the [demo library](../../.assets/demo/README.md#the-demos-library).
Keep the same local shell open through the build and the checks.

## 1. Assemble and build

Choose an empty output directory outside the checkout. A second assembly with the same
inputs leaves the folder as it is. For a server, run `uname -m` on it first.
Use `linux/amd64` for `x86_64`, including when building on an ARM64 Mac. Use
`linux/arm64` for `aarch64` or for a native build on an ARM64 Mac.

```bash
work=$(mktemp -d "${TMPDIR:-/tmp}/layerwise-demo.XXXXXX")
image=layerwise-demo:local
python3 scripts/assemble_demo.py --out "$work/demo"
BUILDX_CONFIG="$work/buildx" docker build --platform linux/amd64 -t "$image" "$work/demo"
```

For a public site, add `--build-arg NEXT_PUBLIC_SITE_URL=https://layerwise.example.org` to the
build, with the real address and no trailing slash. The sitemap and the link preview use it; without
it they point at `http://localhost:3000`.

Assemble the library folder the same way, into an empty directory outside the checkout. It
reads `backend/data/library_demo`, or the folder that `--source` names. It checks four
estimators with seven foregrounds and one background each, and the fixed files of every asset.
It refuses any other file, and writes nothing when a check fails.

```bash
python3 scripts/assemble_demo.py --library "$work/library"
```

## 2. Start and measure

Start with two CPUs and a 7 GiB container limit. The local measurements used Docker
Desktop with about 7.7 GiB total. The container reads the library from a read-only mount at
`/app/library`, as it does on the server.

```bash
url=http://127.0.0.1:17860
container=layerwise-demo-local
start_demo() {
  docker run -d --rm --name "$container" --cpus=2 --memory=7g \
    -v "$work/library:/app/library:ro" \
    -p 127.0.0.1:17860:7860 "$image" || return
  for attempt in {1..120}; do
    if curl -fsS --max-time 2 "$url/" > "$work/page.html" 2>/dev/null &&
       curl -fsS --max-time 2 "$url/api/libraries" > "$work/libraries.json" 2>/dev/null; then
      return 0
    fi
    sleep 0.1
  done
  docker logs "$container"
  return 1
}
time start_demo
docker image inspect "$image" --format '{{.Size}} bytes ({{.Architecture}})'
jq -e 'length == 4 and all(.[]; .n_foregrounds == 7 and .n_backgrounds == 1)' "$work/libraries.json"
library=$(jq -r '.[] | select(.name == "da2-large") | .id' "$work/libraries.json")

for size in 512 1024; do
  curl -fsS --max-time 600 -o "$work/sequence-$size.json" \
    -w "$size px: %{time_total}s (%{http_code})\n" -H 'Content-Type: application/json' \
    -d "{\"library\":\"$library\",\"size\":$size,\"frames\":80,\"n_objects_min\":4,\"n_objects_max\":4}" \
    "$url/api/sequences"
  jq -e --argjson size "$size" \
    '.cached == false and .size == $size and .frames == 80 and (.streams | has("bokeh"))' \
    "$work/sequence-$size.json"
  docker exec "$container" cat /sys/fs/cgroup/memory.peak
done
```

In the earlier two-core test on an ARM64 Mac, the page and API were ready in 1.24 s.
With four objects and 80 frames, generation took 39.3 s at 512 px and 119.4 s at 1024 px.
Peak memory reached 5.7 GB, including filesystem cache. Start a fresh container to measure
an uncached run again.
On an x86-64 workstation with 24 threads, the same container limit of two CPUs and 7 GiB took
30.6 s at 512 px and 126.7 s at 1024 px for 80 frames with four objects, behind Caddy and nginx.

## 3. Check playback and concurrent requests

Open `http://127.0.0.1:17860/demo`, click **Generate sequence**, and watch the progress bar.
By default the demo runs one generation at a time. While one is active, send a second request that
accepts NDJSON. It waits in a line instead of being refused, and the first line it gets is
`{"queued": {"ahead": 0}}`. A request that does not accept NDJSON waits without any answer.
`curl` stops after 8 seconds here and reports a timeout, which is expected.

```bash
curl -sS -N --max-time 8 -H 'Content-Type: application/json' -H 'Accept: application/x-ndjson' \
  -d "{\"library\":\"$library\",\"seed\":301,\"size\":512,\"frames\":80}" "$url/api/sequences"
```

When the first generation finishes, play the Bokeh pane and add Occlusion from the
stream picker. Stop the container when you finish.

```bash
docker stop "$container"
```

### Several generations at once

`LAYERWISE_DEMO_CONCURRENCY` sets how many generations run at once, and defaults to 1. Each runs
on one core unless `LAYERWISE_BOKEH_WORKERS` splits it among several processes, which write the
same files. To try them, add `-e LAYERWISE_DEMO_CONCURRENCY=2 -e LAYERWISE_BOKEH_WORKERS=2` to the
`docker run` in step 2. Each process takes about 1 GiB at 1024 px, so raise `--cpus` and `--memory`
before you raise either number.

A visitor who arrives when every slot is taken waits in a first-in-first-out line, and the page
says how many are ahead. The line holds twice as many visitors as there are slots, and the next
one is refused with HTTP 429. Someone who closes the page while waiting leaves the line, and a
generation that has started always finishes and stays cached.

The demo renders up to 1024 px and answers a larger size with HTTP 422. The container keeps the
six most recent sequences, or twice the slot count when that is more. `OMP_NUM_THREADS`,
`MKL_NUM_THREADS` and `OPENBLAS_NUM_THREADS` are 1 in the image, so each process stays on its
own core.

On the lab machine (x86-64, seven cores, 20 GB, thread counts of 1), one render at 512 px took
48 s and peaked at 0.5 GiB. Seven at once took 99 s, five took 69 s, and the container peaked
at 1.7 GiB. One render at 1024 px peaked at 1.1 GiB, and seven at once took 293 s and peaked at
4.7 GiB. Two threads per render were only 10 to 12 percent faster for a single visitor.

## Run it on the server

[Set up the server](set-up-the-server.md) takes a fresh Ubuntu server to the running site. It
uploads the library folder that you assembled in step 1, ships this image with one command
that restores the previous image if the new one does not answer, and checks the site and its
limit on generations. Once its [automatic deploy](set-up-the-server.md#automatic-deploy) is
set up, GitHub Actions builds this image after every green `main` and releases it, so the image
build of step 1 is for testing by hand. The server still needs the library folder of step 1.
