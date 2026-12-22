#!/usr/bin/env bash
set -euo pipefail

fail() {
    printf '%s\n' "$*" >&2
    exit 1
}

[[ $EUID -eq 0 ]] || fail "Run bootstrap as root."
# shellcheck source=/dev/null
. /etc/os-release
[[ $ID == ubuntu && ($VERSION_ID == 24.04 || $VERSION_ID == 26.04) ]] || fail "Ubuntu 24.04 or 26.04 is required."

export LC_ALL=C DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l
deploy_user=${DEPLOY_USER:-ubuntu}
[[ $deploy_user =~ ^[a-z_][a-z0-9_-]{0,31}$ && $deploy_user != root ]] \
    || fail "DEPLOY_USER must name a non-root account."
if [[ -n ${SSH_CONNECTION:-} ]]; then
    read -r client_addr _ server_addr server_port <<< "$SSH_CONNECTION"
    [[ $server_port == 22 ]] || fail "Bootstrap expects SSH on port 22."
else
    client_addr=127.0.0.1
    server_addr=127.0.0.1
fi

work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT

write_config() {
    local path=$1 mode=$2 pending
    if [[ -f $path && ! -L $path && $(stat -c '%u:%g:%a' "$path") == "0:0:$mode" ]] \
        && cmp -s "$work/config" "$path"; then
        printf 'ok %s\n' "$path"
    else
        pending=$(mktemp "$path.XXXXXX")
        install -o root -g root -m "$mode" "$work/config" "$pending"
        mv -Tf -- "$pending" "$path"
        printf 'changed %s\n' "$path"
    fi
}

ensure_directory() {
    local path=$1 mode=$2
    [[ ! -L $path ]] || fail "Expected a directory at $path."
    if [[ -d $path && $(stat -c '%U:%G:%a' "$path") == "$deploy_user:$deploy_group:$mode" ]]; then
        printf 'ok %s\n' "$path"
    else
        install -d -o "$deploy_user" -g "$deploy_group" -m "$mode" "$path"
        printf 'changed %s\n' "$path"
    fi
}

apt-get update
apt-get -y -o Dpkg::Options::=--force-confold upgrade
apt-get -y install ca-certificates curl rsync ufw unattended-upgrades

if ! id "$deploy_user" >/dev/null 2>&1; then
    useradd --create-home --shell /bin/bash --password '*' "$deploy_user"
    printf 'changed account %s\n' "$deploy_user"
else
    printf 'ok account %s\n' "$deploy_user"
fi
# A cloud image's own user has no password, and its "!" reads as a locked account below.
if [[ $(getent shadow "$deploy_user" | cut -d: -f2) == '!' ]]; then
    usermod -p '*' "$deploy_user"
    printf 'changed password field of %s\n' "$deploy_user"
fi
IFS=: read -r _ _ deploy_uid _ _ deploy_home deploy_shell < <(getent passwd "$deploy_user")
[[ $deploy_uid != 0 && -d $deploy_home ]] || fail "Invalid deploy account or home directory."
deploy_group=$(id -gn "$deploy_user")

authorized_keys=$deploy_home/.ssh/authorized_keys
ensure_directory "$deploy_home/.ssh" 700
[[ ! -L $authorized_keys && ( ! -e $authorized_keys || -f $authorized_keys ) ]] \
    || fail "Expected a regular file at $authorized_keys."
if [[ ! -f $authorized_keys ]]; then
    install -o "$deploy_user" -g "$deploy_group" -m 600 /dev/null "$authorized_keys"
fi
if [[ $(stat -c '%U:%G:%a' "$authorized_keys") != "$deploy_user:$deploy_group:600" ]]; then
    chown "$deploy_user:$deploy_group" "$authorized_keys"
    chmod 600 "$authorized_keys"
    printf 'changed ownership or mode for %s\n' "$authorized_keys"
fi

public_key='^(ssh-(ed25519|rsa)|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)[[:blank:]]'
is_public_key() {
    [[ $1 =~ $public_key ]] || return 1
    printf '%s\n' "$1" > "$work/key"
    ssh-keygen -lf "$work/key" >/dev/null 2>&1
}

if [[ ${DEPLOY_SSH_KEY+x} ]]; then
    printf '%s\n' "$DEPLOY_SSH_KEY" > "$work/keys"
elif [[ -r /root/.ssh/authorized_keys ]]; then
    cp /root/.ssh/authorized_keys "$work/keys"
else
    : > "$work/keys"
fi
keys_added=0
while IFS= read -r key || [[ -n $key ]]; do
    if is_public_key "$key" && ! grep -Fxq -- "$key" "$authorized_keys"; then
        if [[ -s $authorized_keys && $(tail -c 1 "$authorized_keys" | wc -l) -eq 0 ]]; then
            printf '\n' >> "$authorized_keys"
        fi
        printf '%s\n' "$key" >> "$authorized_keys"
        (( keys_added += 1 ))
    fi
done < "$work/keys"
if (( keys_added )); then
    printf 'changed %s (%s keys added)\n' "$authorized_keys" "$keys_added"
else
    printf 'ok %s\n' "$authorized_keys"
fi

printf '%s ALL=(ALL:ALL) NOPASSWD: ALL\n' "$deploy_user" > "$work/config"
visudo -cf "$work/config"
write_config /etc/sudoers.d/90-deploy 440

if [[ ! -s /etc/apt/keyrings/docker.asc ]]; then
    install -d -m 755 /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o "$work/config"
    write_config /etc/apt/keyrings/docker.asc 644
else
    printf 'ok /etc/apt/keyrings/docker.asc\n'
fi
cat > "$work/config" <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $VERSION_CODENAME
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
write_config /etc/apt/sources.list.d/docker.sources 644
apt-get update
apt-get -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
if ! systemctl is-enabled --quiet docker.service || ! systemctl is-active --quiet docker.service; then
    systemctl enable --now docker.service
    printf 'changed docker.service\n'
else
    printf 'ok docker.service\n'
fi
if ! grep -Fxq docker < <(id -nG "$deploy_user" | tr ' ' '\n'); then
    usermod -aG docker "$deploy_user"
    printf 'changed Docker group membership for %s\n' "$deploy_user"
else
    printf 'ok Docker group membership for %s\n' "$deploy_user"
fi
ensure_directory /opt/layerwise-demo 755

effective=$(/usr/sbin/sshd -T)
grep -Fxq 'port 22' <<< "$effective" || fail "Keep SSH on port 22 before enabling the firewall."
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
if ! grep -Fxq 'DEFAULT_INPUT_POLICY="DROP"' /etc/default/ufw; then
    ufw default deny incoming
fi
if ! grep -Fxq 'DEFAULT_OUTPUT_POLICY="ACCEPT"' /etc/default/ufw; then
    ufw default allow outgoing
fi
if ! grep -Fxq 'ENABLED=yes' /etc/ufw/ufw.conf; then
    ufw --force enable
    printf 'changed firewall\n'
else
    printf 'ok firewall\n'
fi

cat > "$work/config" <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
write_config /etc/apt/apt.conf.d/20auto-upgrades 644
cat > "$work/config" <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
EOF
write_config /etc/apt/apt.conf.d/52layerwise-reboot 644

# Check the account and the effective SSH settings before asking the daemon to reload.
read -r home_uid home_mode < <(stat -Lc '%u %a' "$deploy_home")
[[ ( $home_uid == "$deploy_uid" || $home_uid == 0 ) && $(( 8#$home_mode & 8#22 )) == 0 ]] \
    || fail "Unsafe ownership or permissions on $deploy_home."
if [[ ! -x $deploy_shell ]] || ! grep -Fxq -- "$deploy_shell" /etc/shells; then
    fail "$deploy_user needs a login shell."
fi
IFS=: read -r _ password _ _ _ _ _ expires _ < <(getent shadow "$deploy_user")
if [[ $password == '!'* ]] || ! runuser -u "$deploy_user" -- true; then
    fail "$deploy_user is locked or cannot start a session."
fi
# runuser does not notice an expired account, but SSH refuses one.
if [[ -n $expires ]] && (( expires <= $(date +%s) / 86400 )); then
    fail "$deploy_user has expired."
fi

has_usable_key() {
    local algorithms=$1 key type
    while IFS= read -r key || [[ -n $key ]]; do
        if is_public_key "$key"; then
            read -r type _ <<< "$key"
            if [[ ,$algorithms, == *",$type,"* ]] ||
                [[ $type == ssh-rsa && ,$algorithms, == *,rsa-sha2-*,* ]]; then
                return 0
            fi
        fi
    done < "$authorized_keys"
    return 1
}

has_usable_key "$(sed -n 's/^pubkeyacceptedalgorithms //p' <<< "$effective")" \
    || fail "No usable key for $deploy_user. Set DEPLOY_SSH_KEY or install a root SSH key first."

validate_ssh() {
    local account effective algorithms
    /usr/sbin/sshd -t || return 1
    for account in "$deploy_user" root; do
        effective=$(/usr/sbin/sshd -T -C \
            "user=$account,host=$client_addr,addr=$client_addr,laddr=$server_addr,lport=22") || return 1
        grep -Fxq 'permitrootlogin no' <<< "$effective" &&
            grep -Fxq 'passwordauthentication no' <<< "$effective" &&
            grep -Fxq 'kbdinteractiveauthentication no' <<< "$effective" || return 1
        [[ $account == root ]] && continue
        grep -Fxq 'pubkeyauthentication yes' <<< "$effective" &&
            grep -Fxq 'authenticationmethods publickey' <<< "$effective" &&
            grep -Eq '^authorizedkeysfile (.* )?(\.ssh/authorized_keys|%h/\.ssh/authorized_keys)( |$)' <<< "$effective" &&
            grep -Fxq 'forcecommand none' <<< "$effective" &&
            grep -Fxq 'chrootdirectory none' <<< "$effective" &&
            grep -Fxq 'revokedkeys none' <<< "$effective" || return 1
        if grep -Eq '^(allowusers|denyusers|allowgroups|denygroups) ' <<< "$effective"; then
            return 1
        fi
        algorithms=$(sed -n 's/^pubkeyacceptedalgorithms //p' <<< "$effective")
        has_usable_key "$algorithms" || return 1
    done
}

sshd_config=/etc/ssh/sshd_config.d/00-layerwise.conf
cat > "$work/config" <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AuthenticationMethods publickey
EOF
if [[ -e $sshd_config ]]; then
    cp -a -- "$sshd_config" "$work/sshd.before"
fi
ssh_changed=$(write_config "$sshd_config" 644)
if ! validate_ssh || ! systemctl try-reload-or-restart ssh.service; then
    if [[ -e $work/sshd.before ]]; then
        cp -a -- "$work/sshd.before" "$sshd_config"
    else
        rm -- "$sshd_config"
    fi
    fail "SSH validation or reload failed. Check $deploy_user's key access and SSH settings."
fi
printf '%s\n' "$ssh_changed"
if [[ -e /var/run/reboot-required ]]; then
    printf 'A reboot is required. Keep this session open while you test a second SSH login.\n'
else
    printf 'No reboot required. Keep this session open while you test a second SSH login.\n'
fi
