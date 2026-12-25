# دليل النشر والتشغيل الإنتاجي على Hostinger KVM 4 (Production Deployment Runbook)

> **الإصدار المستهدف:** `v1.0-launch`
> **مواصفات السيرفر المعتمدة:** Hostinger KVM 4 (`4 vCPU` · `16 GB RAM` · `200 GB NVMe SSD` · `Ubuntu 24.04 LTS`)
> **المعمارية:** Docker Compose (12 حاوية معزولة) + Caddy 2 On-Demand TLS + PostgreSQL 16 RLS + Redis 7 + Gotenberg 8 + Laravel Reverb

---

## 1. المتطلبات وتأمين خادم Ubuntu (`UFW` + SSH + Docker)

اتصل بالخادم بصلاحية `root` ثم نفّذ التهيئة الأمنية الأساسية:

```bash
# تحديث النظام وتثبيت الأدوات الأساسية
apt update && apt upgrade -y
apt install -y ca-certificates curl gnupg git ufw fail2ban openssl

# إنشاء مستخدم نشر غير جذري
adduser deploy
usermod -aG sudo deploy

# تفعيل الجدار الناري UFW (فتح المنافذ 22 و 80 و 443 فقط — حجب 5432/6379/3000/8000/8080 تماماً)
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp   # HTTP/3 (QUIC) لـ Caddy 2
ufw --force enable
ufw status verbose
```

تثبيت Docker Engine و Docker Compose Plugin رسمياً:

```bash
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
apt update && apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
usermod -aG docker deploy
```

> **ملاحظة:** فعّل `Swap` بسعة `2 GB` احتياطياً فقط وتأكد من عدم كشف أي منفذ غير `22/80/443`.

---

## 2. إعداد سجلات DNS وبريد Resend

### 2.1 سجلات DNS لنطاق المنصة (`domain.com`)
وجّه السجلات التالية إلى عنوان `IPv4` الخاص بخادم Hostinger KVM 4 (مثال: `203.0.113.10`):

| النوع (Type) | الاسم (Host / Name) | القيمة (Target) | الغرض |
| :---: | :--- | :--- | :--- |
| `A` | `@` | `<SERVER_IPV4>` | الموقع التعريفي والـ CMS (`domain.com`) |
| `A` | `www` | `<SERVER_IPV4>` | إعادة توجيه/خدمة `www.domain.com` |
| `A` | `superadmin` | `<SERVER_IPV4>` | بوابة السوبر أدمن (`superadmin.domain.com`) |
| `A` | `api` | `<SERVER_IPV4>` | الـ API المركزي (`api.domain.com`) |
| `A` | `ws` | `<SERVER_IPV4>` | خادم Laravel Reverb WebSockets (`ws.domain.com`) |
| `A` | `*` | `<SERVER_IPV4>` | نطاقات الشركات الفرعية (`{slug}.domain.com` و `/pos`) |

> **دعم النطاقات المخصصة للشركات (`custom_domain`):** يطلب العميل إنشاء سجل `CNAME` يشير إلى `domain.com` (أو `A` إلى `<SERVER_IPV4>`) ثم يُضاف النطاق في لوحة السوبر أدمن؛ يتحقق Caddy تلقائياً عبر `/api/v1/internal/caddy/ask` ويصدر شهادة TLS تلقائياً.

### 2.2 سجلات البريد في Resend (`SPF` + `DKIM` + `DMARC`)
1. أضف نطاقك (`domain.com`) داخل لوحة **Resend** → **Domains**.
2. انسخ سجلات `TXT` و `MX` المطلوبة إلى مزود DNS:
   - **DKIM:** سجلات `resend._domainkey` (أو الـ 3 سجلات `CNAME` التي يوفرها Resend).
   - **SPF:** سجل `TXT` على النطاق الفرعي المخصص للإرسال (`send.domain.com`) يتضمن `v=spf1 include:amazonses.com ~all`.
   - **DMARC:** سجل `TXT` باسم `_dmarc` بقيمة `v=DMARC1; p=quarantine; rua=mailto:dmarc@domain.com`.
3. بعد ظهور حالة **Verified**، أنشئ مفتاح API بصلاحية **Sending Access** وضعه في `RESEND_API_KEY`.

---

## 3. استنساخ المشروع وتجهيز ملفات البيئة الإنتاجية

سجّل الدخول بحساب `deploy`:

```bash
sudo mkdir -p /opt/accounting /var/backups/accounting
sudo chown -R deploy:deploy /opt/accounting /var/backups/accounting
cd /opt/accounting
git clone <YOUR_GIT_REPO_URL> .
git checkout v1.0-launch
```

### 3.1 إنشاء المفاتيح الآمنة
```bash
# 1. توليد كلمات مرور ومفاتيح عشوائية قوية
openssl rand -base64 32   # BACKUP_ENCRYPTION_KEY
openssl rand -hex 24      # POSTGRES_ADMIN_PASSWORD
openssl rand -hex 24      # DB_APP_PASSWORD
openssl rand -hex 24      # REDIS_PASSWORD
openssl rand -hex 16      # REVERB_APP_KEY
openssl rand -hex 24      # REVERB_APP_SECRET
```

### 3.2 تهيئة `docker/.env.prod` و `backend/.env`
```bash
cp docker/.env.prod.example docker/.env.prod
cp backend/.env.production.example backend/.env
chmod 600 docker/.env.prod backend/.env
```

عدّل الملفين وتأكد من التطابق الدقيق للمتغيرات المشتركة بينهما:
- `POSTGRES_ADMIN_PASSWORD` في `docker/.env.prod` === `DB_MIGRATOR_PASSWORD` في `backend/.env`.
- `DB_APP_PASSWORD` في `docker/.env.prod` === `DB_PASSWORD` في `backend/.env`.
- `REDIS_PASSWORD` و `REVERB_APP_KEY` متطابقان تماماً في الملفين.
- `BASE_DOMAIN` في `docker/.env.prod` يطابق `TENANCY_BASE_DOMAIN` و`CORS_ALLOWED_ORIGIN_PATTERNS` في `backend/.env`.

توليد `APP_KEY` للباك-إند:
```bash
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod build backend
APP_KEY=$(docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod run --rm backend php artisan key:generate --show)
sed -i "s|^APP_KEY=.*|APP_KEY=${APP_KEY}|" backend/.env
```

---

## 4. النشر الأول وإنشاء حساب السوبر أدمن

```bash
chmod +x docker/scripts/*.sh docker/postgres/init-prod.sh docker/backend/entrypoint.sh

# تنفيذ سكريبت النشر المتكامل (يبني الصور، يشغل الهجرات على pgsql_migrator، يضبط الكاش، ويفحص /health/ready)
./docker/scripts/deploy.sh
```

إنشاء الباقات الافتراضية وإعدادات الموقع التعريفي وحساب السوبر أدمن الأولي (مرة واحدة فقط عند الإطلاق):
```bash
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod exec -T backend \
    php artisan db:seed --force
```

التحقق الخارجي بعد النشر:
```bash
curl -fsS https://api.domain.com/api/v1/health/ready
curl -fsS https://api.domain.com/api/v1/public/site | head -c 300
# يجب أن يرجع المسار الداخلي 404 من الخارج (محجوب بواسطة Caddy):
curl -i https://api.domain.com/api/v1/internal/caddy/ask?domain=domain.com
```

> **مهم أمنياً:** بعد تسجيل الدخول إلى `https://superadmin.domain.com` لأول مرة، احذف سطور `SEED_SUPER_ADMIN_*` من `backend/.env` وقم بتدوير كلمة المرور فوراً.

---

## 5. توزيع الموارد (Hostinger KVM 4 — 16 GB RAM)

| الخدمة | حد الذاكرة (`mem_limit`) | الدور |
| :--- | :---: | :--- |
| `postgres` | `4 GB` | PostgreSQL 16 + RLS (`shared_buffers=2GB`, `effective_cache_size=6GB`) |
| `gotenberg` | `1.5 GB` | توليد PDF عربي A4 (Noto Arabic المدمج، بدون JS خارجي) |
| `backend` | `1.5 GB` | PHP 8.4-FPM + OPcache + Nginx (المنفذ الداخلي `8000`) |
| `queue` | `1 GB` | معالجة بريد Resend، حملات البريد، واستيراد Excel الكبير |
| `redis` | `1 GB` | كاش ذكي + طوابير + Rate Limiting (`noeviction`) |
| `web` | `768 MB` | Next.js 15.5 Standalone SSR (الموقع التعريفي والـ CMS) |
| `reverb` | `512 MB` | خادم WebSockets (الشات الداخلي + شاشة المطبخ KDS) |
| `caddy` | `256 MB` | Reverse Proxy + On-Demand TLS (الوحيد المكشوف على `80/443`) |
| `scheduler` | `256 MB` | Laravel Scheduler (`schedule:work`) |
| `super-admin`, `tenant`, `pos` | `128 MB × 3` | واجهات SPA/PWA خفيفة عبر `nginx:1.27-alpine` |
| **الإجمالي المخصص** | **`~11.2 GB`** | يترك **`~4.8 GB`** لنظام التشغيل وكاش NVMe |

---

## 6. جدولة النسخ الاحتياطي المشفر والرفع الخارجي (Cloudflare R2 / S3)

### 6.1 تهيئة `rclone` لـ Cloudflare R2 (اختياري وموصى به)
```bash
sudo apt install -y rclone
rclone config   # أنشئ remote باسم `r2` من نوع S3 / Cloudflare R2
```
ثم فعّل في `docker/.env.prod`:
```env
OFFSITE_BACKUP_TOOL=rclone
OFFSITE_BACKUP_REMOTE=r2:accounting-backups/postgres
```

### 6.2 جدولة النسخ اليومي الساعة 02:30 صباحاً (UTC) عبر `cron`
```bash
crontab -e
```
أضف السطر التالي:
```cron
30 2 * * * /opt/accounting/docker/scripts/backup-postgres.sh >> /var/log/accounting-backup.log 2>&1
```

### 6.3 اختبار الاستعادة واسترداد الكوارث (Disaster Recovery)
1. **اختبار نسخة احتياطية بأمان على قاعدة مؤقتة دون المساس بالإنتاج:**
   ```bash
   ./docker/scripts/restore-postgres.sh /var/backups/accounting/accounting_accounting_YYYYMMDDTHHMMSSZ.dump.enc \
       --target-db accounting_restore_verify
   ```
2. **الاستعادة الكاملة لقاعدة الإنتاج (تتطلب تأكيداً صريحاً `--confirm`):**
   ```bash
   # أوقف الكتابة مؤقتاً قبل الاستعادة
   docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod stop backend queue scheduler reverb
   ./docker/scripts/restore-postgres.sh /var/backups/accounting/<BACKUP_FILE>.dump.enc --confirm
   docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod start backend queue scheduler reverb
   ```

---

## 7. التحديث الآمن والتراجع عبر Git Tags (Safe Rollback)

لتحديث الخادم إلى إصدار جديد:
```bash
cd /opt/accounting
git fetch --tags
git checkout v1.x.x
./docker/scripts/deploy.sh   # يأخذ نسخة احتياطية مشفرة تلقائياً قبل البناء والهجرات
```

للتراجع السريع لإصدار سابق مستقر (مثلاً `v1.0-launch`):
```bash
cd /opt/accounting
git checkout v1.0-launch
./docker/scripts/deploy.sh
# وإذا تضمن الإصدار الجديد ترحيلات قاعدة بيانات مكسورة، استعد النسخة الاحتياطية التي أخذها deploy.sh قبل التحديث.
```
