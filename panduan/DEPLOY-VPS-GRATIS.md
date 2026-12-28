# Deploy Bot ke VPS Gratis — Oracle Cloud Always Free (ARM64)

Panduan ini menjelaskan cara mendapatkan **VPS gratis permanen** yang speknya cukup
untuk Amaori Renako Bot, lalu deploy otomatis sampai bot jalan dan siap pairing.

> Spek yang dibutuhkan bot (lihat README → Spesifikasi Server):
> **minimal 2 GB RAM + 2 GB swap + 1.5 vCPU + 5 GB disk**, rekomendasi 4 GB RAM / 4 vCPU.
> Kalau 9router + bridge aktif: 4 GB RAM / 3 vCPU / 8 GB disk.

---

## 1. Rekomendasi: Oracle Cloud Always Free — Ampere A1

| Resource | Always Free (per Des 2026) | Kebutuhan bot |
|---|---|---|
| CPU | **2 OCPU ARM (Ampere A1)** | min 1.5 vCPU ✅ |
| RAM | **12 GB** | rekomendasi 4 GB ✅ |
| Storage | **200 GB** total block volume (boot 50 GB) | min 5 GB ✅ |
| Bandwidth | **10 TB outbound / bulan** | ✅ |
| Biaya | **Rp 0 — selalu gratis**, bukan trial | ✅ |

Sumber: dokumentasi resmi Oracle *Always Free Resources*
(<https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm>).

Ini satu-satunya cloud gratis yang speknya **di atas rekomendasi** bot dan tetap
hidup 24/7 tanpa sleep.

### Perbandingan opsi gratis lain (kenapa tidak dipilih)

| Opsi | Spek gratis | Verdict |
|---|---|---|
| **Oracle Cloud Always Free A1** | 2 OCPU · 12 GB RAM · 200 GB | ✅ **Pilih ini** |
| Google Cloud Free Tier `e2-micro` | 1 vCPU shared · **1 GB RAM** · 30 GB | ❌ di bawah RAM minimum (2 GB) |
| AWS / Azure free tier (12 bulan) | ~1 GB RAM | ❌ di bawah minimum + cuma 12 bulan |
| Railway Free | $5 kredit/bulan, maks **0.5 GB RAM** per service | ❌ RAM tidak cukup |
| Render Free | **512 MB RAM**, sleep, disk tidak persisten | ❌ tidak cukup & session WA bisa hilang |
| Fly.io Free | kredit $5/bulan; 1 GB RAM ≈ $6.70/bln | ❌ kredit tidak cukup untuk 24/7 |
| Koyeb | free tier sudah tidak ada (Pro $29/bln + compute) | ❌ |
| GitHub Codespaces / HF Spaces | gratis tapi ephemeral / tidur / bukan untuk bot 24/7 | ❌ |

Kalau Oracle tidak bisa dipakai (kartu ditolak / region penuh terus), cadangannya
adalah **VPS murah berbayar** 2–4 GB RAM (RackNerd, Hetzner, IDCloudHost, Biznet Gio,
dll. — kisaran Rp50–100 ribuan/bulan).

---

## 2. Hal yang perlu diketahui sebelum mulai

- **Butuh kartu kredit/debit (Visa/Mastercard) untuk verifikasi akun Oracle.**
  Akun Always Free tidak ditagih selama hanya memakai resource Always Free.
  Jangan membuat resource di luar kuota Always Free (mis. volume tambahan,
  GPU, atau shape berbayar) supaya tidak kena tagihan.
- **Pilih Home Region dengan benar saat daftar** — region tidak bisa diganti
  setelah akun jadi. Pilih yang terdekat: **Singapore (`ap-singapore-1`)**.
- **ARM64 (aarch64), bukan x86.** Mayoritas dependensi sudah punya build ARM64;
  script deploy menyiapkan compiler untuk jaga-jaga. Fitur yang butuh browser
  (Puppeteer/screenshot) perlu Chromium tambahan dan paling mungkin bermasalah di
  ARM — fitur inti bot (AI, downloader, sticker, RPG, panel) jalan normal.
- **Out of host capacity:** kalau muncul error ini saat membuat VM A1, coba
  availability domain lain, ulangi beberapa saat lagi, atau coba region lain.
- **Idle reclamation:** Oracle bisa menarik kembali instance Always Free yang
  dianggap idle (selama 7 hari: persentil ke-95 CPU < 20%, network < 20%, dan
  khusus A1 memori < 20%). Bot dengan RAM 12 GB bisa terlihat "idle" karena
  pemakaian RAM-nya kecil. Banyak pengguna meng-upgrade akun ke **Pay As You Go**
  (resource Always Free tetap gratis) untuk mengurangi risiko ini — kalau
  memilih itu, pasang budget alert dan jangan pakai resource berbayar. Selalu
  simpan backup `session/` dan `src/database/` juga.
- **Jangan pernah membagikan private key SSH, isi `session/`, atau API key.**

---

## 3. Langkah 1 — Daftar akun Oracle Cloud

1. Buka <https://signup.cloud.oracle.com/>.
2. Isi email, negara (Indonesia), dan verifikasi.
3. Pilih **Home Region: Singapore** (atau region terdekat lain).
4. Masukkan kartu kredit/debit untuk verifikasi (ada hold kecil sementara,
   bukan tagihan; akun tetap Always Free).
5. Selesaikan verifikasi. Setelah masuk ke OCI Console, pastikan akun berada di
   mode **Always Free** (atau Free Trial yang nanti otomatis jadi Always Free).

---

## 4. Langkah 2 — Buat VM gratis

Di OCI Console: **Compute → Instances → Create instance**.

| Setting | Nilai |
|---|---|
| Name | `rara-bot` |
| Compartment | (default) |
| Placement / Availability domain | coba AD pertama; kalau *out of host capacity*, coba AD lain |
| Image | **Canonical Ubuntu 24.04** (atau 22.04) |
| Shape | **Ampere A1 Flex** → centang *Always Free-eligible* |
| OCPU | **2** (maksimal Always Free) |
| Memory (GB) | **12** (maksimal Always Free) |
| Boot volume | **50 GB** (default, masih dalam kuota 200 GB) |
| Public IPv4 | **Assign a public IPv4 address: Yes** |
| SSH keys | **Paste public keys** (lihat cara buat key di bawah) |

### Buat SSH key di komputer kamu (sekali saja)

**Windows (PowerShell):**

```powershell
ssh-keygen -t ed25519 -C "rara-bot"
# Enter terus (path default %USERPROFILE%\.ssh\id_ed25519)
Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub
```

Salin seluruh isi `id_ed25519.pub` (mulai `ssh-ed25519 ...`) ke kolom
**Paste public keys** di Oracle.

**Linux / macOS:**

```bash
ssh-keygen -t ed25519 -C "rara-bot"
cat ~/.ssh/id_ed25519.pub
```

Setelah VM dibuat, catat **Public IP address**-nya (mis. `152.xx.xx.xx`).

### Tes koneksi SSH

```bash
# Linux / macOS (pastikan izin key 600: chmod 600 ~/.ssh/id_ed25519)
ssh -i ~/.ssh/id_ed25519 ubuntu@PUBLIC_IP

# Windows PowerShell
ssh -i $env:USERPROFILE\.ssh\id_ed25519 ubuntu@PUBLIC_IP
```

Kalau berhasil masuk, lanjut deploy.

---

## 5. Langkah 3 — Deploy otomatis (satu perintah)

Script `deploy/setup-vps.sh` akan: membuat swap 4 GB, install ffmpeg + build tools,
Node.js 22, PM2, clone repo, install dependensi, lalu menjalankan bot via PM2
dengan nomor pairing yang kamu berikan.

Di dalam SSH (VPS):

```bash
sudo apt-get update && sudo apt-get install -y git

# Ambil script deploy (repo publik)
git clone --depth 1 https://github.com/AsifLelay/Amaori-Renako-Bot.git /tmp/rara-src

# Ganti nomor di bawah dengan NOMOR WA YANG AKAN DIJADIKAN BOT
sudo bash /tmp/rara-src/deploy/setup-vps.sh --pairing 6281234567890
```

> Kalau folder `deploy/` belum ada di GitHub (belum di-commit/push), upload dulu
> dari komputer lokal:
>
> ```bash
> scp -i ~/.ssh/id_ed25519 -r deploy ubuntu@PUBLIC_IP:/tmp/rara-deploy
> ```
>
> lalu di VPS: `sudo bash /tmp/rara-deploy/setup-vps.sh --pairing 6281234567890`

Proses ini bisa **5–15 menit** (install dependensi di ARM64 cukup berat).
Output akhir akan menampilkan ringkasan dan perintah lanjutan.

---

## 6. Langkah 4 — Pairing WhatsApp

1. Lihat log untuk mendapatkan **kode pairing 8 digit**:

   ```bash
   sudo -u ubuntu -H pm2 logs rara-bot --lines 120
   ```

2. Di HP yang memakai nomor bot: **WhatsApp → Perangkat Tertaut → Tautkan
   Perangkat → Tautkan dengan nomor telepon**, lalu masukkan kode 8 digit.
3. Tunggu sampai log menunjukkan bot terhubung. Tekan `Ctrl+C` untuk keluar dari
   tampilan log (bot tetap jalan di PM2).
4. Cek status:

   ```bash
   sudo -u ubuntu -H pm2 status
   ```

   Status harus `online`. Session tersimpan di `/opt/rara-bot/session` dan
   otomatis dipakai ulang saat restart.

5. Kirim `.menu` dari nomor owner ke nomor bot untuk tes.

> Kalau lupa/ingin mengulang pairing: hapus `/opt/rara-bot/session/*` lalu
> restart dengan nomor pairing:
>
> ```bash
> sudo -u ubuntu -H bash -lc "cd /opt/rara-bot && rm -rf session/* && \
>   APP_DIR=/opt/rara-bot PAIRING_NUMBER=6281234567890 \
>   pm2 startOrRestart deploy/ecosystem.config.cjs --update-env && pm2 save"
> ```

---

## 7. Operasional sehari-hari

Semua perintah dijalankan di VPS sebagai user `ubuntu`.

```bash
# Status proses
sudo -u ubuntu -H pm2 status

# Log realtime
sudo -u ubuntu -H pm2 logs rara-bot

# Restart
sudo -u ubuntu -H pm2 restart rara-bot

# Stop / start
sudo -u ubuntu -H pm2 stop rara-bot
sudo -u ubuntu -H pm2 start rara-bot

# Update bot ke commit terbaru
sudo -u ubuntu -H bash -lc "cd /opt/rara-bot && git pull && \
  PUPPETEER_SKIP_DOWNLOAD=true npm ci --omit=dev --no-audit --no-fund && \
  pm2 restart rara-bot"
```

PM2 sudah didaftarkan ke systemd (`pm2 startup`) dan disimpan (`pm2 save`),
jadi bot otomatis hidup lagi kalau VPS reboot.

### Backup data penting

Yang tidak ikut git dan wajib di-backup: `session/` (kredensial WhatsApp) dan
`src/database/` (user, premium, setting, RPG, dll).

```bash
# Di komputer lokal
scp -i ~/.ssh/id_ed25519 -r ubuntu@PUBLIC_IP:/opt/rara-bot/session ./backup-session
scp -i ~/.ssh/id_ed25519 -r ubuntu@PUBLIC_IP:/opt/rara-bot/src/database ./backup-database
```

### Monitor resource

```bash
free -h          # RAM + swap
df -h /          # disk
pm2 monit        # CPU/RAM proses bot (keluar dengan q)
```

---

## 8. Troubleshooting

| Masalah | Solusi |
|---|---|
| Kode pairing tidak muncul | `pm2 logs rara-bot --lines 120`; pastikan nomor yang dipakai benar dan belum terdaftar di 4 perangkat tertaut |
| Bot minta pairing ulang setelah restart | Session tidak tersimpan — cek folder `/opt/rara-bot/session` dan pastikan bot dijalankan sebagai user yang sama (`ubuntu`) |
| `npm install` gagal di ARM64 | Pastikan build tools terpasang: `sudo apt-get install -y build-essential python3 pkg-config libcairo2-dev libjpeg-dev libpango1.0-dev libgif-dev librsvg2-dev`; lihat error di log |
| Fitur browser/Puppeteer error | Di ARM64 butuh Chromium tambahan; fitur inti tetap jalan. Set `PUPPETEER_EXECUTABLE_PATH` kalau sudah pasang Chromium |
| Bot mati sendiri / OOM | Cek `free -h` dan `pm2 logs`; swap 4 GB sudah dibuat script. Naikkan `max_memory_restart` di `deploy/ecosystem.config.cjs` bila perlu |
| VM hilang setelah beberapa hari | Kemungkinan kena *idle reclamation* Oracle — lihat bagian 2, pertimbangkan upgrade Pay As You Go atau backup rutin |
| `Out of host capacity` saat buat VM | Coba availability domain lain / ulangi / ganti region |
| Update `git pull` ditolak | Pastikan folder milik `ubuntu`: `sudo chown -R ubuntu:ubuntu /opt/rara-bot` |

---

## 9. Alternatif cepat (berbayar murah) — kalau Oracle tidak memungkinkan

VPS x86_64 2 GB RAM / 2 vCPU / 40+ GB disk sudah lebih dari cukup untuk bot.
Script `deploy/setup-vps.sh` yang sama bisa dipakai di VPS Ubuntu/Debian mana pun:

```bash
ssh root@IP_VPS
apt-get update && apt-get install -y git
git clone --depth 1 https://github.com/AsifLelay/Amaori-Renako-Bot.git /tmp/rara-src
sudo bash /tmp/rara-src/deploy/setup-vps.sh --pairing 6281234567890
```

Untuk x86_64, fitur browser lebih mudah karena Chromium apt tersedia.
