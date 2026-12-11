---
type: how-to
status: active
tags: [how-to, demo, deployment]
---

# Deploy the demo as a container

Build and test the CPU demo locally, then run the same image on one server. The image holds
the project page at `/`, the viewer at `/demo` and the API under `/api`, so a single machine
and a single address carry the whole site.
Run the local commands from the repository root in Bash. You need Docker, Python 3, Git,
curl, jq, and the [demo library](../../.assets/demo/README.md#the-demos-library).
Keep the same local shell open through the build, checks, and archive export.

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

## 2. Start and measure

Start with two CPUs and a 7 GiB container limit. The local measurements used Docker
Desktop with about 7.7 GiB total.

```bash
url=http://127.0.0.1:17860
container=layerwise-demo-local
start_demo() {
  docker run -d --rm --name "$container" --cpus=2 --memory=7g \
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
The image was 1.83 GB on ARM64 and 2.01 GB on AMD64. With four objects and 80 frames,
generation took 39.3 s at 512 px and 119.4 s at 1024 px. Peak memory reached 5.7 GB,
including filesystem cache. Start a fresh container to measure an uncached run again.
On an x86-64 workstation with 24 threads, the same container limit of two CPUs and 7 GiB took
30.6 s at 512 px and 126.7 s at 1024 px for 80 frames with four objects, behind Caddy and nginx.

## 3. Check playback and concurrent requests

Open `http://127.0.0.1:17860/demo`, click **Generate sequence**, and watch the progress bar.
While generation is active, send a second request. It should return HTTP 429.

```bash
curl -sS -w '\nHTTP %{http_code}\n' -H 'Content-Type: application/json' \
  -d "{\"library\":\"$library\",\"seed\":301,\"size\":512,\"frames\":80}" "$url/api/sequences"
```

When the first generation finishes, play the Bokeh pane and add Occlusion from the
stream picker. The demo keeps the six most recent sequence directories. Stop the
container when you finish.

```bash
docker stop "$container"
```

## Run it on the server

The server needs Docker with the Compose plugin and SSH access for an account with Docker
rights. It needs ports 80 and 443 open to visitors, in the provider's firewall too. A server
without a GPU is enough: the demo renders on the CPU.

| Resource | Suggested size |
|---|---|
| CPU | 4 cores or more (the container takes 2) |
| RAM | 8 GB, or more if the machine runs other things |
| Disk | 20 GB |

`deploy/demo/compose.yaml` runs two containers. `demo` is the image, which is not published to
the host. `caddy` is the only thing the internet reaches: it terminates TLS, gets and renews a
certificate by itself when `SITE_ADDRESS` is a domain, and forwards everything to `demo`. In
front of the API, the demo's nginx lets one address start three generations in a row and then
one every twenty seconds, and the API itself runs one generation at a time, so a stranger
cannot hold the CPU. A refused start answers HTTP 429 with a short message the page shows. Page, video and progress requests are not limited.

1. Build for the server's CPU architecture as shown in
   [Assemble and build](#1-assemble-and-build). To ship an archive, save it on the build host,
   copy it and the two files of `deploy/demo/` (`compose.yaml` and `Caddyfile`) into one
   folder on the server over SSH, and load it there. If you ship through a registry, pull the
   image on the server instead.

   ```bash
   set -o pipefail
   docker save "$image" | gzip > "$work/layerwise-demo.tar.gz"
   ```

   ```bash
   docker load -i layerwise-demo.tar.gz
   ```

2. Point the domain's A record at the server. Create no AAAA record: the compose file
   publishes the ports on IPv4 only, because Docker's IPv6 proxy would hide each visitor's
   address and the per-address limit would count them all as one. Then start or update the site from the folder
   that holds `compose.yaml` and `Caddyfile`. On an update, repeat step 1 with the new image
   first: Compose recreates `demo` when its image changed, which clears its sequence cache,
   and leaves Caddy and its certificate alone. The containers restart after a reboot. Set
   `LAYERWISE_DEMO_IMAGE` if the loaded or pulled tag differs from `layerwise-demo:local`.
   Without `SITE_ADDRESS`, Caddy serves plain HTTP on the ports below, which is what a
   rehearsal wants (`HTTP_PORT` and `HTTPS_PORT` move them off 80 and 443).

   ```bash
   SITE_ADDRESS=layerwise.example.org docker compose up -d
   ```

3. Check the site. The pages and the library list should answer, and the library list
   should name all four libraries.

   ```bash
   url="https://layerwise.example.org"
   for path in / /demo /media/night-allinfocus.mp4 /api/libraries; do
     curl -fsS -o /dev/null -w "$path %{http_code}\n" "$url$path"
   done
   curl -fsS "$url/api/libraries" | jq -e 'select(length == 4) | map(.name)'
   ```

4. Check the limit. Six starts in a few seconds from one address are answered with the
   status codes 200, 200, 200 and then 429 for the rest.

   ```bash
   library=$(curl -fsS "$url/api/libraries" | jq -r '.[] | select(.name == "da2-large") | .id')
   for seed in 1 2 3 4 5 6; do
     curl -sS -o /dev/null -w "%{http_code} " -H 'Content-Type: application/json' \
       -d "{\"library\":\"$library\",\"seed\":$seed,\"size\":64,\"frames\":2}" "$url/api/sequences"
   done; echo
   ```

To stop the site, run `docker compose down` in the same folder. The certificates stay in a
named volume, so starting again does not ask for new ones.
