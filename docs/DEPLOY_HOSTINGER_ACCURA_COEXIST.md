# دليل النشر الإنتاجي المعزول لـ Accura Store على Hostinger (`191.45.2.5`)

> **النطاق الرسمي:** `store-accura.com` (`www`, `api`, `admin`, `app`, `pos`, `ws`, `*.store-accura.com`)
> **السيرفر المستهدف:** `191.45.2.5` (`Ubuntu 24.04 LTS` · `15 GB RAM` · `142 GB` قرص متاح)
> **وضع التشغيل:** تعايش معزول 100% بجانب `/opt/store-message` وحاوية `sm_caddy` (**صفر منافذ منشورة على المضيف · صفر ثانية توقف لـ `storemessage.net`**)

---

## المعمارية الشبكية للتعايش الآمن

```text
Internet (Ports 80 / 443)
        │
        ▼
  [ sm_caddy ]  (مملوكة لـ /opt/store-message — لا تُوقف ولا يُعاد إنشاؤها)
    ├── storemessage.net ────────────► store-message_sm_internal (غير ممسوسة 100%)
    └── store-accura.com + *.store-accura.com
            │  (عبر شبكة الجسر المعزولة `accura_edge` فقط)
            ▼
      [ accura_gateway:80 ]  (Caddy داخلي — auto_https off)
            │  (عبر الشبكة الداخلية المعزولة `accura_internal`)
            ├── store-accura.com           ──► accura_web:3000 (Next.js 15 SSR + SEO)
            ├── api.store-accura.com       ──► accura_backend:8000 (Laravel 12 API)
            ├── admin.store-accura.com     ──► accura_super_admin:80
            ├── app.store-accura.com       ──► accura_tenant:80 (+ /api/* → backend, /app/* → reverb)
            ├── pos.store-accura.com       ──► accura_pos:80 (+ /api/* → backend, /app/* → reverb)
            ├── ws.store-accura.com        ──► accura_reverb:8080
            ├── *.store-accura.com / :80   ──► accura_tenant:80 (+ /api/*, /app/*, /pos → pos.store-accura.com)
            └── /internal/caddy/ask        ──► accura_backend:8000/api/v1/internal/caddy/ask (مع X-Caddy-Ask-Secret)
```

---

## الخطوة 1 (اختيارية وموصى بها): إضافة 4 GB Swap للحماية من ذروة البناء

أظهر فحص السيرفر أن مساحة الـ Swap الحالية `0B`. يُنصح بإضافة ملف Swap احتياطي سعة `4 GB`:

```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

---

## الخطوة 2: استنساخ المستودع داخل `/opt/accura-store`

```bash
sudo mkdir -p /opt/accura-store /opt/accura-store-backups
sudo chown -R "$USER":"$USER" /opt/accura-store /opt/accura-store-backups
git clone <YOUR_GITHUB_REPO_URL> /opt/accura-store
cd /opt/accura-store
git checkout main
```

---

## الخطوة 3: تجهيز ملفي البيئة الإنتاجيين (`docker/.env.accura` و`backend/.env`)

1. أنشئ ملف Docker:
   ```bash
   cp docker/.env.accura.example docker/.env.accura
   chmod 600 docker/.env.accura
   ```
   ولّد الأسرار القوية واملأ جميع قيم `CHANGE_ME_*` داخل `docker/.env.accura`:
   ```bash
   echo "APP_KEY=base64:$(openssl rand -base64 32)"
   echo "POSTGRES_ADMIN_PASSWORD=$(openssl rand -hex 24)"
   echo "DB_APP_PASSWORD=$(openssl rand -hex 24)"
   echo "REDIS_PASSWORD=$(openssl rand -hex 24)"
   echo "REVERB_APP_KEY=$(openssl rand -hex 16)"
   echo "REVERB_APP_SECRET=$(openssl rand -hex 24)"
   echo "CADDY_ASK_SECRET=$(openssl rand -hex 32)"
   echo "BACKUP_ENCRYPTION_KEY=$(openssl rand -base64 32)"
   ```

2. أنشئ ملف الباك-إند `backend/.env`:
   ```bash
   cp backend/.env.production.example backend/.env
   chmod 600 backend/.env
   ```
   وتأكد من تطابق القيم التالية تماماً مع `docker/.env.accura`:
   - `APP_NAME="Accura Store"` · `APP_ENV=production` · `APP_DEBUG=false`
   - `APP_URL=https://api.store-accura.com` · `BASE_DOMAIN=store-accura.com` · `TENANCY_BASE_DOMAIN=store-accura.com`
   - `FRONTEND_WEB_URL=https://store-accura.com` · `TENANT_PORTAL_URL=https://app.store-accura.com`
   - `CORS_ALLOWED_ORIGINS=https://store-accura.com,https://www.store-accura.com,https://admin.store-accura.com,https://app.store-accura.com,https://pos.store-accura.com`
   - `CORS_ALLOWED_ORIGIN_PATTERNS=^https://[a-z0-9-]+\.store-accura\.com$`
   - `DB_HOST=accura_postgres` · `DB_MIGRATOR_HOST=accura_postgres` · `REDIS_HOST=accura_redis` · `GOTENBERG_URL=http://accura_gotenberg:3000`
   - `APP_KEY` · `DB_PASSWORD` · `DB_MIGRATOR_PASSWORD` · `REDIS_PASSWORD` · `REVERB_APP_ID` · `REVERB_APP_KEY` · `REVERB_APP_SECRET` · `CADDY_ASK_SECRET` · `RESEND_API_KEY`

---

## الخطوة 4: تشغيل النشر الكامل والربط الحي بـ `sm_caddy` (0 ثانية توقف)

```bash
cd /opt/accura-store
chmod +x docker/scripts/*.sh
./docker/scripts/deploy-accura-coexist.sh
```

ما ينفذه السكربت تلقائياً بالترتيب:
1. التحقق من صلاحية `docker-compose.coexist.yml` وبناء الصور الإنتاجية المعزولة (`accura_*`).
2. تشغيل `accura_postgres`, `accura_redis`, `accura_gotenberg` وانتظار جاهزيتها (`healthy`).
3. تشغيل الترحيلات على `pgsql_migrator` وإنشاء `storage:link` وبذر `PlansAndCmsSeeder` فقط (بدون شركات وهمية).
4. تفعيل `config:cache`, `route:cache`, `view:cache` وتشغيل `accura_queue`, `accura_scheduler`, `accura_reverb`, الواجهات الأربع، و`accura_gateway`.
5. استدعاء `attach-to-sm-caddy.sh` الذي يربط `sm_caddy` بشبكة `accura_edge`، يحفظ نسخة احتياطية من `/opt/store-message/deploy/caddy/Caddyfile`، يكتب التحديث مع **حفظ الـ inode** (`cat >`)، يتحقق بـ `caddy validate` (مع تراجع تلقائي عند أي خطأ)، ثم يعيد التحميل بـ `caddy reload` دون قطع اتصال واحد عن `storemessage.net`.
6. التحقق الحي من استجابة `HTTP 200` لكل من `https://storemessage.net` و`https://store-accura.com` و`https://api.store-accura.com/api/v1/health/ready`.

---

## الخطوة 5: إنشاء حساب السوبر أدمن الإنتاجي الأول

```bash
docker compose -p accura-store -f /opt/accura-store/docker/docker-compose.coexist.yml --env-file /opt/accura-store/docker/.env.accura \
  exec -T accura_backend php artisan tinker --execute='
    \App\Models\SuperAdmin::query()->firstOrCreate(
      ["email" => "admin@store-accura.com"],
      [
        "name" => "Accura Platform Owner",
        "password" => "REPLACE_WITH_STRONG_PASSWORD",
        "is_active" => true,
        "locale" => "ar",
      ]
    );
    echo "Super Admin ready.\n";
  '
```

---

## الخطوة 6: جدولة النسخ الاحتياطي اليومي (احتفاظ 14 يوماً)

```bash
(crontab -l 2>/dev/null | grep -v 'backup-accura-coexist.sh'; echo '30 2 * * * /opt/accura-store/docker/scripts/backup-accura-coexist.sh >> /opt/accura-store-backups/backup.log 2>&1') | crontab -
```

---

## الخطوة 7: فحوصات ما بعد الإطلاق والتراجع الطارئ

```bash
# 1. التأكد أن storemessage.net يعمل بلا أي تأثر
curl -I https://storemessage.net

# 2. التحقق من كامل نطاقات Accura Store ومسارات الـ SEO
curl -I https://store-accura.com
curl -sS https://store-accura.com/robots.txt
curl -sS https://store-accura.com/sitemap.xml
curl -sS https://api.store-accura.com/api/v1/health/ready
curl -sS https://api.store-accura.com/api/v1/public/branding
curl -I https://admin.store-accura.com
curl -I https://app.store-accura.com
curl -I https://pos.store-accura.com

# 3. التحقق من إغلاق المسار الداخلي خارجياً (يجب أن يعيد 404)
curl -i "https://api.store-accura.com/api/v1/internal/caddy/ask?domain=store-accura.com"

# 4. حالة الحاويات والموارد
docker ps --filter "name=accura_" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

### التراجع الطارئ (فصل Accura Store عن `sm_caddy` بـ 0 ثانية توقف):
```bash
/opt/accura-store/docker/scripts/attach-to-sm-caddy.sh --detach
```
