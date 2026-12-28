#!/usr/bin/env bash
# ============================================================
#  Rara AI / Amaori Renako Bot - One-shot VPS setup
#  Target : Ubuntu 22.04/24.04 atau Debian 12+ (arm64 / x86_64)
#  Contoh : sudo bash deploy/setup-vps.sh --pairing 6281234567890
# ============================================================
set -Eeuo pipefail

REPO_URL="${REPO_URL:-https://github.com/AsifLelay/Amaori-Renako-Bot.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/rara-bot}"
APP_NAME="${APP_NAME:-rara-bot}"
PAIRING_NUMBER="${PAIRING_NUMBER:-}"

log()  { printf '\033[1;32m[setup]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn ]\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Pemakaian:
  sudo bash deploy/setup-vps.sh [opsi]

Opsi:
  --pairing <nomor>   Nomor WhatsApp bot (contoh 6281234567890 / 0812...).
                      Kalau diisi, bot langsung dijalankan via PM2 setelah setup.
  --dir <path>        Lokasi instalasi (default: /opt/rara-bot)
  --repo <url>        URL git repo (default: repo Amaori-Renako-Bot)
  --branch <nama>     Branch git (default: main)
  --name <nama>       Nama proses PM2 (default: rara-bot)
  -h, --help          Tampilkan bantuan ini
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --pairing) PAIRING_NUMBER="${2:-}"; shift 2 ;;
    --pairing=*) PAIRING_NUMBER="${1#*=}"; shift ;;
    --dir) APP_DIR="${2:-}"; shift 2 ;;
    --dir=*) APP_DIR="${1#*=}"; shift ;;
    --repo) REPO_URL="${2:-}"; shift 2 ;;
    --branch) BRANCH="${2:-}"; shift 2 ;;
    --name) APP_NAME="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die "Argumen tidak dikenal: $1 (pakai --help)" ;;
  esac
done

[[ $EUID -eq 0 ]] || die "Jalankan sebagai root: sudo bash $0"
command -v apt-get >/dev/null || die "Script ini untuk Ubuntu/Debian (apt)."
command -v systemctl >/dev/null || warn "systemd tidak terdeteksi; auto-start boot mungkin tidak jalan."

# Bersihkan nomor pairing: hanya digit
PAIRING_NUMBER="$(printf '%s' "$PAIRING_NUMBER" | tr -cd '0-9')"

# User yang akan menjalankan bot (hindari root)
if [[ -n "${SUDO_USER:-}" && "${SUDO_USER}" != "root" ]]; then
  RUN_USER="$SUDO_USER"
elif id -u ubuntu >/dev/null 2>&1; then
  RUN_USER="ubuntu"
else
  RUN_USER="root"
fi
RUN_HOME="$(getent passwd "$RUN_USER" | cut -d: -f6)"
[[ -n "$RUN_HOME" ]] || RUN_HOME="/home/$RUN_USER"

run_as_user() {
  if [[ "$RUN_USER" == "root" ]]; then
    bash -lc "$1"
  else
    sudo -u "$RUN_USER" -H bash -lc "$1"
  fi
}

log "User runtime : $RUN_USER ($RUN_HOME)"
log "Folder app   : $APP_DIR"
log "Arsitektur   : $(uname -m) | $(. /etc/os-release && echo "$PRETTY_NAME")"

# ------------------------------------------------------------
# 1. Swap 4 GB (minimal 2 GB sesuai README)
# ------------------------------------------------------------
SWAP_BYTES="$(swapon --show --bytes --noheadings 2>/dev/null | awk '{s+=$3} END {print s+0}')"
if [[ "${SWAP_BYTES:-0}" -lt 2147483648 ]]; then
  if [[ ! -f /swapfile ]] || ! swapon --show=NAME --noheadings 2>/dev/null | grep -qx '/swapfile'; then
    log "Membuat swap 4 GB di /swapfile..."
    if [[ ! -f /swapfile ]]; then
      fallocate -l 4G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=4096 status=none
      chmod 600 /swapfile
      mkswap /swapfile >/dev/null
    fi
    swapon /swapfile
  fi
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
else
  log "Swap sudah cukup, lewati pembuatan swap."
fi

# ------------------------------------------------------------
# 2. Paket sistem (ffmpeg, build tools untuk canvas/sharp, lib chromium opsional)
# ------------------------------------------------------------
export DEBIAN_FRONTEND=noninteractive
log "Update apt & install paket dasar..."
apt-get update -y
apt-get install -y --no-install-recommends \
  ca-certificates curl gnupg git ffmpeg unzip tzdata \
  build-essential python3 pkg-config \
  libcairo2-dev libjpeg-dev libpango1.0-dev libgif-dev librsvg2-dev \
  libpng-dev libfreetype6-dev

# Library chromium (best-effort; beda nama paket antara Ubuntu 22.04 & 24.04)
for pkg in \
  libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libxcomposite1 libxdamage1 \
  libxrandr2 libgbm1 libxss1 libxtst6 libxi6 fonts-liberation; do
  apt-get install -y --no-install-recommends "$pkg" >/dev/null 2>&1 || true
done
apt-get install -y --no-install-recommends libasound2t64 >/dev/null 2>&1 \
  || apt-get install -y --no-install-recommends libasound2 >/dev/null 2>&1 || true

# Timezone Asia/Jakarta
if command -v timedatectl >/dev/null 2>&1; then
  timedatectl set-timezone Asia/Jakarta >/dev/null 2>&1 || true
fi

# ------------------------------------------------------------
# 3. Node.js >= 22.22.2 (NodeSource) + PM2
# ------------------------------------------------------------
NEED_NODE="22.22.2"
need_install_node=1
if command -v node >/dev/null 2>&1; then
  HAVE_NODE="$(node -v | sed 's/^v//')"
  if [[ "$(printf '%s\n%s\n' "$NEED_NODE" "$HAVE_NODE" | sort -V | head -n1)" == "$NEED_NODE" ]]; then
    need_install_node=0
    log "Node.js v$HAVE_NODE sudah memenuhi syarat."
  else
    warn "Node.js v$HAVE_NODE terlalu lama (butuh >= v$NEED_NODE), pasang ulang..."
  fi
fi
if [[ "$need_install_node" -eq 1 ]]; then
  log "Install Node.js 22 LTS dari NodeSource..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
log "Node.js: $(node -v) | npm: $(npm -v)"

if ! command -v pm2 >/dev/null 2>&1; then
  log "Install PM2..."
  npm install -g pm2 --no-audit --no-fund
fi
log "PM2: $(pm2 -v 2>/dev/null || echo terpasang)"

# ------------------------------------------------------------
# 4. Clone / update repository
# ------------------------------------------------------------
if [[ -d "$APP_DIR/.git" ]]; then
  log "Update repo di $APP_DIR..."
  git -C "$APP_DIR" fetch origin "$BRANCH"
  git -C "$APP_DIR" checkout "$BRANCH"
  git -C "$APP_DIR" pull --ff-only origin "$BRANCH"
else
  if [[ -d "$APP_DIR" && -n "$(ls -A "$APP_DIR" 2>/dev/null)" ]]; then
    die "Folder $APP_DIR sudah ada tapi bukan repo git dan tidak kosong."
  fi
  log "Clone repo ke $APP_DIR..."
  mkdir -p "$(dirname "$APP_DIR")"
  git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

mkdir -p "$APP_DIR"/{session,logs,tmp,storage,vendor/yt-dlp,src/database}
chown -R "$RUN_USER:$RUN_USER" "$APP_DIR"

# ------------------------------------------------------------
# 5. Install dependensi Node (sebagai user runtime)
# ------------------------------------------------------------
log "Install dependensi npm (bisa 5-15 menit di ARM64)..."
run_as_user "cd '$APP_DIR' && export PUPPETEER_SKIP_DOWNLOAD=true && export NODE_ENV=production && \
  (npm ci --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund)"

if [[ ! -f "$APP_DIR/.env" ]]; then
  log "Tulis .env default..."
  cat > "$APP_DIR/.env" <<EOF
NODE_ENV=production
BOT_NAME=Amaori Renako Bot
BOT_VERSION=24.2.8
TZ=Asia/Jakarta
EOF
  chown "$RUN_USER:$RUN_USER" "$APP_DIR/.env"
fi

# ------------------------------------------------------------
# 6. PM2: start (opsional jika nomor pairing diisi) + auto-start boot
# ------------------------------------------------------------
if [[ -n "$PAIRING_NUMBER" ]]; then
  log "Start bot via PM2 dengan nomor pairing $PAIRING_NUMBER..."
  run_as_user "cd '$APP_DIR' && APP_DIR='$APP_DIR' APP_NAME='$APP_NAME' PAIRING_NUMBER='$PAIRING_NUMBER' \
    pm2 startOrRestart '$APP_DIR/deploy/ecosystem.config.cjs' --update-env && pm2 save"
else
  log "Belum ada --pairing; bot belum dijalankan."
fi

# Daftarkan PM2 ke systemd agar bot hidup lagi setelah reboot
if command -v systemctl >/dev/null 2>&1; then
  log "Daftarkan PM2 startup systemd untuk user $RUN_USER..."
  pm2 startup systemd -u "$RUN_USER" --hp "$RUN_HOME" >/dev/null 2>&1 || \
    warn "pm2 startup gagal otomatis; jalankan manual: pm2 startup systemd -u $RUN_USER --hp $RUN_HOME"
fi

cat <<EOF

============================================================
  Setup selesai.
============================================================
Lokasi app   : $APP_DIR
User runtime : $RUN_USER

Langkah berikutnya (kalau tadi belum pakai --pairing):

  sudo -u $RUN_USER -H bash -lc "cd $APP_DIR && \\
    APP_DIR=$APP_DIR APP_NAME=$APP_NAME PAIRING_NUMBER=628xxxxxxxxxx \\
    pm2 startOrRestart deploy/ecosystem.config.cjs --update-env && pm2 save"

Lihat log & kode pairing 8 digit:

  sudo -u $RUN_USER -H pm2 logs $APP_NAME --lines 120

Masukkan kode di WhatsApp nomor bot:
  Perangkat Tertaut -> Tautkan Perangkat -> Tautkan dengan nomor telepon

Cek status / restart / update:

  sudo -u $RUN_USER -H pm2 status
  sudo -u $RUN_USER -H pm2 restart $APP_NAME
  cd $APP_DIR && git pull && sudo -u $RUN_USER -H npm ci --omit=dev && sudo -u $RUN_USER -H pm2 restart $APP_NAME
============================================================
EOF
