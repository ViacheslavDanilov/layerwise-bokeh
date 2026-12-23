---
type: how-to
status: active
tags: [how-to, demo, deployment, server, contabo, runbook]
related: [deploy-the-demo]
---

# Set up the server

A fresh Contabo Cloud VPS 8 goes from its first root login to the running site in nine steps. You do them once, alone, from your computer. After that, one command updates the site and undoes an update that does not start, and [GitHub can run that command for you](#automatic-deploy) after every green `main`.

**Steps 4 and 5 have run on the real server.** The rest was written before the server existed, so it claims nothing about Contabo's panel or firewall. Treat its first run as the test, and fix the page where the server differs.

## What runs on the server

The server runs two containers from `deploy/demo/compose.yaml`. `demo` is the image: the project page at `/`, the viewer at `/demo` and the API under `/api`. `caddy` is the only container the internet reaches. It terminates TLS, gets and renews a certificate by itself, and forwards every request to `demo`.

The image holds code only. The demo library is CC BY-NC data, so it lives in a folder on the server and mounts read-only at `/app/library`. You upload that folder once.

The machine has 8 vCPU, 24 GB RAM, 300 GB SSD and an x86-64 CPU. It has no GPU, and the demo needs none: it renders on the CPU. The image is about 2 GB and the library is about 113 MB, so the disk is far larger than the site needs.

## Before you start

You need Docker, Python 3, Git, `ssh`, `rsync`, curl, jq, `dig` and the [demo library](../../.assets/demo/README.md#the-demos-library) on your computer. Run every command from the repository root in Bash, in one shell. The variables below, and the build of [Deploy the demo as a container](deploy-the-demo.md), carry across the steps. Replace the values first.

```bash
ip=203.0.113.10               # the server's IPv4 address, from Contabo
domain=layerwise.example.org  # the site's address, without https://
server=ubuntu@$ip
```

## 1. Order the server

1. Order a Cloud VPS 8 and choose the **Ubuntu 26.04** image (24.04 works too), the plain system with no control panel. `bootstrap.sh` refuses to run on any other release.
2. Contabo emails the server's IPv4 address and a root password.
3. Contabo's own firewall is optional. If you attach one, allow TCP 22, 80 and 443. Without 80 and 443, Caddy cannot get its certificate and visitors cannot connect. The Ubuntu firewall that `bootstrap.sh` turns on is separate, and allows the same three ports.
4. Snapshots (three on this plan) are not a backup of the library. You rebuild the library from your own copy, so the server holds nothing you cannot make again.

## 2. Point the domain at the server

Create an A record for the domain with the server's IPv4 address, and a CNAME record for `www` that points at the domain. Create no AAAA record, even though the server may have an IPv6 address. The compose file publishes ports on IPv4 only, because Docker's IPv6 proxy would hide each visitor's address, and the per-address limit would count all visitors as one.

Do this before the first release. Caddy asks for the certificate when it first starts, and it needs the name to reach the server by then.

```bash
dig +short A "$domain"
dig +short AAAA "$domain"
dig +short CNAME "www.$domain"
```

The first command prints the server's address, the second prints nothing and the third prints the domain.

## 3. Log in as root and change the password

Install your SSH key first, then change the emailed password. If you have no key, `ssh-keygen -t ed25519` makes one.

```bash
ssh-copy-id "root@$ip"
ssh -t "root@$ip" passwd
```

The first command asks you to trust the server's host key (answer yes) and for the emailed password, once. The second logs in with your key and asks for a new password twice. Keep it in your password manager. The emailed one traveled by email. `bootstrap.sh` never touches root's password, and Contabo's VNC console still accepts it if SSH locks you out.

## 4. Run the bootstrap script

`bootstrap.sh` turns the plain image into a host that takes SSH keys only. It runs as root, in a session that you keep open until step 5 says you may close it.

```bash
scp deploy/demo/bootstrap.sh "root@$ip:"
ssh "root@$ip"
```

In that root session, run the script.

```bash
bash bootstrap.sh
```

The script does these things, in this order:

1. Updates the system and installs the packages it needs.
2. Takes the `ubuntu` user that the image provides, or creates it, and gives it the SSH keys that root has, which is the key from step 3. To give it another key instead, put that public key line in the variable `DEPLOY_SSH_KEY` in front of the command. To set up another user, name it in the variable `DEPLOY_USER` the same way.
3. Gives `ubuntu` passwordless `sudo`, so that a second run works after root login is off.
4. Installs Docker Engine and the Compose plugin from Docker's apt repository, adds `ubuntu` to the `docker` group, and creates `/opt/layerwise-demo`, owned by `ubuntu`.
5. Turns on the Ubuntu firewall for SSH, TCP 80 and TCP 443 only.
6. Turns on automatic security updates. When one needs a reboot, the server reboots itself at 04:30 by its own clock, and the containers start again by themselves.
7. Last, makes SSH take keys only and refuse root. It first checks that `ubuntu` is neither locked nor expired and has a key that works, validates the settings with `sshd -t`, and reloads SSH, which keeps your open session alive. If a check fails, it stops here with a message and leaves SSH as it was.

It prints `ok` for what was already right and `changed` for what it changed. It never reboots the server. If the last line says a reboot is required, finish step 5 first.

A second run is safe: it prints `ok` for what is already right and changes only what has drifted. Root login is off by then, so run it as `ubuntu`. If you chose another user, set `DEPLOY_USER` on every run, after `sudo`, which drops variables set in front of it. Without it, the script sets up `ubuntu` and takes the passwordless `sudo` away from your user.

```bash
scp deploy/demo/bootstrap.sh "$server:"
ssh "$server" sudo bash bootstrap.sh
```

## 5. Test a second login

Keep the root session open. In a new terminal, with the same variables, log in as `ubuntu` and check that it has `sudo` and Docker rights. Then check that root is refused.

```bash
ssh "$server" 'sudo -n true && docker ps'
ssh -o BatchMode=yes "root@$ip" true
```

The first command prints an empty table of containers and no error. The second fails with `Permission denied (publickey)`.

Close the root session only when both behave this way. If the first command fails, stay in the root session. Deleting `/etc/ssh/sshd_config.d/00-layerwise.conf` and running `systemctl reload ssh` there puts the provider's own SSH settings back.

If step 4 said a reboot is required, run `reboot` in the root session now, wait for the server, and log in as `ubuntu` again.

## 6. Put the files on the server

`/opt/layerwise-demo` holds everything the site needs: `compose.yaml`, `Caddyfile`, `release.sh`, `ci-deploy.sh`, `.env` and, after step 7, the `library` folder. Upload the first five, with `.env` copied from the example. `ci-deploy.sh` is only for [automatic deploys](#automatic-deploy). `bootstrap.sh` installed `rsync` on the server for this and for step 7.

```bash
rsync -a deploy/demo/compose.yaml deploy/demo/Caddyfile deploy/demo/release.sh deploy/demo/ci-deploy.sh "$server:/opt/layerwise-demo/"
rsync -a deploy/demo/.env.example "$server:/opt/layerwise-demo/.env"
```

Set the site address and its `www` name in `.env`, then check that Compose reads it.

```bash
ssh "$server" "sed -i 's/^SITE_ADDRESS=.*/SITE_ADDRESS=$domain/' /opt/layerwise-demo/.env"
ssh "$server" "sed -i 's/^WWW_ADDRESS=.*/WWW_ADDRESS=www.$domain/' /opt/layerwise-demo/.env"
ssh "$server" 'cd /opt/layerwise-demo && docker compose config --quiet && grep -E "^[A-Z]" .env'
```

`docker compose config --quiet` prints nothing when `.env` and `compose.yaml` agree. When a setting is missing, it names it. The `grep` lists the settings:

| Setting | Value | Status |
|---|---|---|
| `SITE_ADDRESS` | your domain | Yours to set. Empty means plain HTTP, which a rehearsal wants. |
| `WWW_ADDRESS` | `www.` and your domain | Caddy sends its visitors to the domain. Empty means no second name. |
| `LAYERWISE_DEMO_IMAGE` | `layerwise-demo:current` | Leave it. `release.sh` moves this tag. |
| `LAYERWISE_DEMO_CPUS` | `7` | One core stays with the system, Caddy and the page. |
| `LAYERWISE_DEMO_MEMORY` | `20g` | About 4 GB stay with the system. With 4 workers, two generations at 1024 px take about 6 GiB together. |
| `LAYERWISE_DEMO_CONCURRENCY` | `2` | How many generations run at once. Others wait in a line. |
| `LAYERWISE_DEMO_WORKERS` | `4` | How many processes one generation is split among. |
| `LAYERWISE_DEMO_LIBRARY` | `/opt/layerwise-demo/library` | Where step 7 uploads the library. |
| `HTTP_PORT`, `HTTPS_PORT` | `80`, `443` | Change them only for a rehearsal, to move Caddy off these ports. |

On a Cloud VPS 8, with 80 frames and 4 workers, one generation takes about 20 s at 512 px and 80 s at 1024 px, against 75 s and 3.5 minutes with 1. Two at once take about 35 s at 512 px, sometimes close to a minute, and 2 minutes at 1024 px. With 6 workers one takes about 16 s and 50 s, but two at once at 512 px take 40 s or more. More workers than cores make nothing faster. After a change of server, start a generation or two and watch `docker stats`.

Once the site runs, a change to `.env` takes effect when you run `docker compose up -d` in the folder. Compose then recreates `demo` with the new values.

## 7. Upload the library

Upload the library before the first release, and do it once. The container mounts the folder read-only, so a release does not change it.

[Assemble and build](deploy-the-demo.md#1-assemble-and-build) makes the folder, `$work/library`, with `scripts/assemble_demo.py --library`. It checks the library on the way. Run that step now if you have not. Then upload the folder.

```bash
rsync -a "$work/library/" "$server:/opt/layerwise-demo/library/"
ssh "$server" 'find /opt/layerwise-demo/library -type f | wc -l'
```

The count is 176: four estimators, each with seven foregrounds of six files and one background of two files. The container reads the folder as user 1000, so every file must be readable by all users. They are when your `umask` is 022, the usual setting.

Without the library the first release fails. Docker does not start a container whose mount folder is missing. An empty folder makes `/api/libraries` answer 503 until the release gives up. Either way `release.sh` exits with code 4. Upload the library and release again.

## 8. Ship the first release

You build the image on your computer, never on the server. [Assemble and build](deploy-the-demo.md#1-assemble-and-build) builds it for `linux/amd64`, which the x86-64 server needs. Add its build argument with the public address, `https://$domain`, so that the sitemap and the link preview name the right site. Then send the image to `release.sh`.

```bash
set -o pipefail
docker save "$image" | gzip | ssh "$server" /opt/layerwise-demo/release.sh -
```

The `-` tells `release.sh` to read an image archive from standard input. The image is about 2 GB, so the upload takes as long as your connection needs for that. The script then:

1. Takes a lock, so that two releases never run at once.
2. Loads the archive, remembers the image that is running, and tags the new one `layerwise-demo:current`.
3. Starts `demo` alone, and polls `/api/libraries` until it answers or 180 seconds pass. `RELEASE_DEADLINE` sets another number of seconds.
4. Starts Caddy. The first release pulls Caddy's image from Docker Hub.
5. If `demo` does not answer, prints the last 50 lines of its log, puts the previous image back and exits.
6. After a good release, removes the images that no tag names any more.

It never asks a question, so a script can run it. The last line of a good release reads `Released sha256:... as layerwise-demo:current.` and the exit code is 0. Instead of `-`, `release.sh` also accepts an image reference and pulls it from a registry. An archive is loaded by hand only: a forced SSH command that carries `-` is refused with exit code 2, so a key limited to `release.sh` can name a registry image and nothing else.

If your connection drops while the archive uploads or the image pulls, the release stops with nothing changed (exit code 2). Once the swap has begun, the release finishes without you: the new image stays when it answers, and the previous one comes back when it does not. The output of that stage appears when the script ends, not line by line.

## 9. Check the site

The pages and the library list should answer, and the library list should name all four estimators. Caddy asks for its certificate when it starts, so if `curl` fails with a TLS error, wait a little and run it again.

```bash
url=https://$domain
for path in / /demo /media/night-allinfocus.mp4 /api/libraries; do
  curl -fsS -o /dev/null -w "$path %{http_code}\n" "$url$path"
done
curl -fsS "$url/api/libraries" | jq -e 'select(length == 4) | map(.name)'
curl -sS -o /dev/null -w "%{http_code} %{redirect_url}\n" "https://www.$domain/demo"
```

The last command prints `301` and the same page on the domain without `www`.

Then check the limit on generations. In front of the API, nginx lets one address start three generations in a row and then one every twenty seconds. The API itself runs `LAYERWISE_DEMO_CONCURRENCY` generations at once and holds the rest in a line, so a stranger cannot hold the CPU. A refused start, from nginx or from a full line, answers HTTP 429 with a short message that the page shows. Page, video and progress requests are not limited. Six starts in a few seconds from one address answer 200, 200, 200 and then 429 for the rest.

```bash
library=$(curl -fsS "$url/api/libraries" | jq -r '.[] | select(.name == "da2-large") | .id')
for seed in 1 2 3 4 5 6; do
  curl -sS -o /dev/null -w "%{http_code} " -H 'Content-Type: application/json' \
    -d "{\"library\":\"$library\",\"seed\":$seed,\"size\":64,\"frames\":2}" "$url/api/sequences"
done; echo
```

Open `/demo` on your domain in a browser, click **Generate sequence** and watch the progress bar. The site is up.

## Connect and read the logs

Log in as `ubuntu` with your key, and run every `docker compose` command in `/opt/layerwise-demo`, the folder with `compose.yaml` and `.env`. The project is named `layerwise-demo`.

```bash
ssh "$server"
```

In that session:

```bash
cd /opt/layerwise-demo
docker compose ps
docker compose logs --tail 100 demo
docker compose logs --tail 100 caddy
```

`docker compose ps` lists `demo` as `Up` with `(healthy)`, and `caddy` as `Up`. `demo` is the site and the API. `caddy` shows the certificate request. Add `-f` to a `logs` command to follow it, and press Ctrl-C to stop.

## Update the site

With [automatic deploys](#automatic-deploy) set up, a green `main` updates the site by itself. By hand, build the new image as in step 8 and ship it with the same command. `release.sh` recreates `demo`, which clears its cache of generated sequences, and leaves Caddy and its certificate alone. If the new image does not answer, it restores the previous one and exits with code 1.

When `compose.yaml`, `Caddyfile`, `release.sh` or `ci-deploy.sh` changes, upload them again with the first `rsync` of step 6. When `.env.example` gains a setting, add it to the server's `.env` by hand and run `docker compose up -d`: a release does not touch that file. A changed `Caddyfile` does not reach the running Caddy by itself. After you upload it, run `docker compose restart caddy` in the folder.

## Roll back by hand

`release.sh` goes back by itself when the new image does not answer. It cannot know that an image that answers is wrong. To go back to the image before the last release, run this in `/opt/layerwise-demo`.

```bash
docker tag layerwise-demo:previous layerwise-demo:current && docker compose up -d
```

`layerwise-demo:previous` exists after a release of an image that differs from the one running, so not after the first release. It is one step back only: each such release moves the tag. A failed release and a repeat of the image that already runs leave it where it was. `docker image ls layerwise-demo` lists what the server holds.

## Release exit codes

| Code | Meaning | What to do |
|---|---|---|
| 0 | Released. The new image answered. | Nothing. |
| 1 | The new image did not answer in time. The previous image runs again and answers. | Read the log lines the script printed, or `docker compose logs demo`. Fix the image and release again. |
| 2 | Bad input, or an archive that did not load. Nothing changed. | Read the message. Pass `-` with an archive on standard input, or an image reference. In `.env`, the image must be a local `name:tag` other than `layerwise-demo:previous`. |
| 3 | Another release held the lock for 300 seconds. | Wait for it to end, then release again. |
| 4 | The rollback did not answer, or this was the first release and had no image to go back to. The site is down. | Read the log lines the script printed, fix the cause, such as a missing library, and release again. |

## What not to do

- **Do not run `docker compose down -v`.** The `-v` deletes the volumes, which hold Caddy's certificates. Caddy then asks for new ones, and the authorities limit how often they grant them. Plain `docker compose down` stops the site and keeps the certificates. `docker compose up -d` starts it again.
- **Do not rely on `ufw` to hide a port that Docker publishes.** Docker writes its own firewall rules, so a `ports:` entry in `compose.yaml` is open to the internet whatever `ufw status` says. Only Caddy publishes ports today, 80 and 443.
- **Do not run `docker system prune -a` or `docker image prune -a`.** They delete `layerwise-demo:previous`, the image a rollback needs.
- **Do not build the image on the server.** Build it on your computer and ship it as in step 8.
- **Do not create an AAAA record.** Step 2 says why.

## Automatic deploy

After a green `main`, GitHub builds the image, pushes it to `ghcr.io/viacheslavdanilov/layerwise-demo` and releases it on the server by SSH. This is the Deploy workflow, `.github/workflows/deploy.yaml`. It never builds on the server, and the server runs exactly the image the workflow built, named by its digest.

Two things are already set in the repository settings: the environment `production`, which only `main` may use, and its secret `DEPLOY_SSH_KEY`, the private half of a key made for this and for nothing else. Do not use your own key here. A key that opens a shell is a full login for whoever holds the secret. This key can run one script, and that script accepts one thing: an image of this repository, by digest. Even a leaked key cannot open a shell, forward a port or release another image.

The workflow already names the current server. `DEPLOY_TARGET`, `DEPLOY_KNOWN_HOSTS` and `SITE_URL` at the top of the file hold its account and address, its host key and the site's address. To release to another server, do this once, from your computer, with the variables of [Before you start](#before-you-start):

1. Upload `ci-deploy.sh` with the `rsync` of step 6, if the server was set up before it existed.

2. Authorize the key. The line starts with `restrict`, which turns off the terminal, the forwarding and everything else, and `command=`, which makes the script the only thing the key can run.

   ```bash
   printf '%s\n' 'restrict,command="/opt/layerwise-demo/ci-deploy.sh" ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJaAWcOBUpiQOvmWAsqoU6LllsUcsOuakEKZHPUQKTG0 layerwise-bokeh ci deploy' |
     ssh "$server" 'cat >> ~/.ssh/authorized_keys'
   ```

3. Read the server's host key, and check it against the server itself before you trust it. The workflow refuses any other host key.

   ```bash
   address=<the server's IP address>
   ssh-keyscan -t ed25519 "$address" | tee /dev/stderr | ssh-keygen -lf -
   ssh "$server" 'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub'
   ```

   The two fingerprints must match. The line `ssh-keyscan` printed is the value for `DEPLOY_KNOWN_HOSTS`.

4. In a pull request, replace the three values in `.github/workflows/deploy.yaml`: `DEPLOY_TARGET` with `ubuntu@<the server's IP address>`, `DEPLOY_KNOWN_HOSTS` with the line from step 3, and `SITE_URL` with the public address, `https://` and the domain, or `http://` and the IP address before the domain exists. Check all three yourself: the workflow notices a leftover placeholder, not a value left over from the old server. `SITE_URL` goes into the image, so changing it builds a new image.

5. Make the package public, once, after the workflow has pushed it for the first time: the repository's **Packages** list, `layerwise-demo`, **Package settings**, **Change visibility**. The server pulls without a login, and the image holds code only, never the library. GitHub does not let a public package go back to private.

6. Merge the pull request. The run after it releases the image. Watch it in the **Actions** tab. A release that does not answer rolls back on the server, and the run turns red.

What a deploy does:

- A push that changes nothing the image holds, such as a page of docs or a test, finds the image already built, so the server keeps running it and its cache of generated sequences survives. A push that changes the image restarts the demo, as any release does.
- A run releases the newest commit of `main` that has an image, whichever run it is, so a slow or repeated run never puts an older version back.
- One release runs at a time. A second waits for the first and is never cut in half.

**Stop automatic deploys** by deleting the key's line on the server, which needs no GitHub:

```bash
ssh "$server" "sed -i '/layerwise-bokeh ci deploy/d' ~/.ssh/authorized_keys"
```

**Replace the key** by making a new pair, storing the private half as the secret and swapping the line, then deleting the private file:

```bash
ssh-keygen -t ed25519 -N "" -C "layerwise-bokeh ci deploy" -f "$HOME/layerwise-deploy-key"
gh secret set DEPLOY_SSH_KEY --env production < "$HOME/layerwise-deploy-key"
cat "$HOME/layerwise-deploy-key.pub"
rm "$HOME/layerwise-deploy-key" "$HOME/layerwise-deploy-key.pub"
```

Put the printed public key in the line of step 2 in place of the old one, on the server.
