"""Promtale yerel sunucusu ve SQLite tabanlı kimlik doğrulama API'si."""
from datetime import datetime, timedelta, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from http import cookies
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import base64
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import smtplib
import socket
import sqlite3
import sys
import threading
import urllib.error
import urllib.request

PORT = int(os.environ.get("PORT", "8765"))
ROOT = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("PROMTALE_DATA_DIR", str(ROOT))).resolve()
DB_PATH = DATA_DIR / "promtale.db"
CONTEST_UPLOADS_DIR = DATA_DIR / "uploads" / "contests"
SESSION_COOKIE = "promtale_session"


DEFAULT_FREE_CREDITS = 5
GOOGLE_PLAY_PACKAGE_NAME = os.environ.get("GOOGLE_PLAY_PACKAGE_NAME", "com.promtale.app")
GOOGLE_PLAY_PRODUCT_ID = "promtale_annual_749"
BILLING_MODE = os.environ.get("PROMTALE_BILLING_MODE", "sandbox")  # "sandbox" | "production"


def init_db():
    CONTEST_UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                plan TEXT NOT NULL DEFAULT 'free',
                free_credits INTEGER NOT NULL DEFAULT 5,
                plan_expires_at TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        # Mevcut tabloda yeni kolonlar yoksa ekle
        cols = {row[1] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
        if "plan" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'")
        if "free_credits" not in cols:
            conn.execute(f"ALTER TABLE users ADD COLUMN free_credits INTEGER NOT NULL DEFAULT {DEFAULT_FREE_CREDITS}")
        if "plan_expires_at" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN plan_expires_at TEXT")
        if "is_admin" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0")
        if "bio" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''")
        if "avatar_data" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN avatar_data TEXT DEFAULT ''")
        if "username" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN username TEXT DEFAULT ''")
        if "phone" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN phone TEXT DEFAULT ''")
        if "country" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN country TEXT DEFAULT ''")
        if "city" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN city TEXT DEFAULT ''")
        if "email_verified" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1")
        if "verify_code" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN verify_code TEXT DEFAULT ''")
        if "verify_code_expires" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN verify_code_expires TEXT DEFAULT ''")

        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_unique ON users(LOWER(username)) WHERE username != ''"
        )
        # Mevcut kullanıcılara kullanıcı adı yoksa otomatik ata
        missing_unames = conn.execute(
            "SELECT id, name FROM users WHERE username IS NULL OR TRIM(username) = ''"
        ).fetchall()
        for uid, uname in missing_unames:
            base = re.sub(r"[^a-z0-9_]", "", (uname or "uye").lower().replace(" ", "_"))[:14] or "uye"
            candidate = f"{base}_{uid}"
            conn.execute("UPDATE users SET username = ? WHERE id = ?", (candidate, uid))

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )
        defaults = {
            "annual_price_tl": "749",
            "free_credits_default": "5",
            "guest_credits_default": "2",
            "google_play_product_id": GOOGLE_PLAY_PRODUCT_ID,
            "google_play_package": GOOGLE_PLAY_PACKAGE_NAME,
        }
        for k, v in defaults.items():
            conn.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

        # Varsayılan admin hesabı yoksa oluştur
        has_admin = conn.execute("SELECT 1 FROM users WHERE is_admin = 1 LIMIT 1").fetchone()
        if not has_admin:
            admin_email = os.environ.get("PROMTALE_ADMIN_EMAIL", "admin@promtale.com")
            admin_pw = os.environ.get("PROMTALE_ADMIN_PASSWORD", "promtale123")
            existing = conn.execute("SELECT id FROM users WHERE email = ?", (admin_email,)).fetchone()
            if existing:
                conn.execute("UPDATE users SET is_admin = 1 WHERE id = ?", (existing[0],))
            else:
                conn.execute(
                    "INSERT INTO users (name, email, password_hash, plan, free_credits, is_admin) VALUES (?, ?, ?, 'annual', 999, 1)",
                    ("Promtale Admin", admin_email, hash_password(admin_pw)),
                )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS subscriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                product_id TEXT NOT NULL,
                purchase_token TEXT NOT NULL UNIQUE,
                provider TEXT NOT NULL DEFAULT 'google_play',
                status TEXT NOT NULL,
                expires_at TEXT,
                verified_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS contests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                period_type TEXT NOT NULL DEFAULT 'weekly',
                theme TEXT NOT NULL DEFAULT 'Serbest',
                status TEXT NOT NULL DEFAULT 'active',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS contest_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                contest_id INTEGER NOT NULL,
                user_id INTEGER,
                submitter_key TEXT NOT NULL DEFAULT '',
                author_name TEXT NOT NULL,
                author_avatar TEXT DEFAULT '',
                title TEXT NOT NULL,
                video_filename TEXT NOT NULL,
                duration_sec INTEGER DEFAULT 0,
                votes_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (contest_id) REFERENCES contests(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS contest_votes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                entry_id INTEGER NOT NULL,
                voter_key TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(entry_id, voter_key),
                FOREIGN KEY (entry_id) REFERENCES contest_entries(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS contact_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )

        # Varsayılan Haftanın ve Ayın Şairi yarışmaları yoksa oluştur
        has_contests = conn.execute("SELECT 1 FROM contests LIMIT 1").fetchone()
        if not has_contests:
            conn.execute(
                "INSERT INTO contests (title, period_type, theme, status) VALUES (?, 'weekly', 'Duygu & Ses', 'active')",
                ("Haftanın Şairi Yarışması",),
            )
            conn.execute(
                "INSERT INTO contests (title, period_type, theme, status) VALUES (?, 'monthly', 'Hayat Dersi & Şiir', 'active')",
                ("Ayın Şairi Büyük Yarışması",),
            )
        conn.commit()


def hash_password(password: str, salt: str | None = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    candidate = hash_password(password, salt).split("$", 1)[1]
    return hmac.compare_digest(candidate, expected_hex)


def _smtp_is_configured() -> bool:
    return bool(os.environ.get("SMTP_HOST") and os.environ.get("SMTP_USER") and os.environ.get("SMTP_PASSWORD"))


def send_email(to_email: str, subject: str, html_body: str, text_body: str = "") -> tuple[bool, str | None]:
    host = os.environ.get("SMTP_HOST", "").strip()
    port = int(os.environ.get("SMTP_PORT", "587") or "587")
    user = os.environ.get("SMTP_USER", "").strip()
    password = os.environ.get("SMTP_PASSWORD", "")
    from_email = os.environ.get("SMTP_FROM_EMAIL", user or "info@promtale.com").strip()
    from_name = os.environ.get("SMTP_FROM_NAME", "Promtale").strip()

    if not (host and user and password):
        return False, "SMTP yapılandırılmamış."

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = to_email
    if text_body:
        msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=12) as srv:
                srv.login(user, password)
                srv.sendmail(from_email, [to_email], msg.as_string())
        else:
            with smtplib.SMTP(host, port, timeout=12) as srv:
                srv.ehlo()
                srv.starttls()
                srv.login(user, password)
                srv.sendmail(from_email, [to_email], msg.as_string())
        return True, None
    except Exception as exc:
        print(f"[MAIL_ERR] {to_email}: {exc}", flush=True)
        return False, str(exc)


def send_verification_email(to_email: str, name: str, code: str) -> tuple[bool, str | None]:
    safe_name = html.escape(name or "Şair")
    safe_code = html.escape(code)
    subject = f"Promtale E-posta Doğrulama Kodun: {code}"
    text_body = (
        f"Merhaba {name},\n\n"
        f"Promtale hesabını doğrulamak için 6 haneli kodun: {code}\n"
        "Bu kod 15 dakika boyunca geçerlidir.\n\n"
        "Promtale — Your Story. Your Voice.\nhttps://www.promtale.com"
    )
    html_body = f"""
    <div style="margin:0;padding:24px;background:#090b0f;font-family:'Segoe UI',Arial,sans-serif;color:#f8fafc;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#12151c;border:1px solid rgba(251,191,36,0.28);border-radius:16px;overflow:hidden;">
        <tr>
          <td style="padding:24px 28px;text-align:center;background:linear-gradient(135deg,#181c24,#0f1218);border-bottom:1px solid rgba(251,191,36,0.18);">
            <img src="https://www.promtale.com/assets/promtale-logo.jpg" alt="Promtale" style="height:44px;border-radius:8px;" />
            <div style="margin-top:8px;font-size:12px;color:#fbbf24;letter-spacing:1px;font-weight:700;">YOUR STORY. YOUR VOICE.</div>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h2 style="margin:0 0 10px;font-size:20px;color:#ffffff;">Merhaba {safe_name},</h2>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#cbd5e1;">
              Promtale stüdyo hesabını aktifleştirmek için aşağıdaki 6 haneli doğrulama kodunu kayıt ekranına gir:
            </p>
            <div style="margin:20px 0;padding:18px;text-align:center;background:#090b0f;border:1px dashed rgba(251,191,36,0.55);border-radius:12px;">
              <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#fbbf24;">{safe_code}</span>
            </div>
            <p style="margin:0;font-size:12px;color:#94a3b8;">Bu kod 15 dakika boyunca geçerlidir. Eğer bu işlemi sen yapmadıysan bu e-postayı görmezden gelebilirsin.</p>
          </td>
        </tr>
      </table>
    </div>
    """
    return send_email(to_email, subject, html_body, text_body)


def send_welcome_email(to_email: str, name: str, username: str) -> tuple[bool, str | None]:
    safe_name = html.escape(name or "Şair")
    safe_uname = html.escape(username or "uye")
    subject = "Promtale'e Hoş Geldin! — Your Story. Your Voice."
    text_body = (
        f"Merhaba {name} (@{username}),\n\n"
        "Promtale ailesine hoş geldin! Hesabın doğrulandı ve 5 ücretsiz kullanım hakkın tanımlandı.\n\n"
        "Promtale ile neler yapabilirsin?\n"
        "- Akıllı Teleprompter: Giriş, Gelişme, Dörtlük ve Sonuç yapısında hayat dersleri & anonim şiirler oluştur.\n"
        "- Sinematik Kamera & Sanal Arka Planlar: Renkli / Siyah-Beyaz çekim yap, arka planı kaldır, bulanıklaştır veya yeşil ekran/ofis kullan.\n"
        "- Fon Müziği & Ses Efektleri: Huzurlu fon müzikleri seç, kendi MP3/WAV dosyanı ekle, Stüdyo ve Şiir Yankısı efektleri uygula.\n"
        "- Ayın Şairi Yarışması: Videonu havuza gönder, her ay birinci olarak yıllık 12.000 TL'ye kadar kazanma şansı yakala!\n\n"
        "Hemen Stüdyoyu Aç: https://www.promtale.com/index.html"
    )
    html_body = f"""
    <div style="margin:0;padding:24px;background:#090b0f;font-family:'Segoe UI',Arial,sans-serif;color:#f8fafc;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#12151c;border:1px solid rgba(251,191,36,0.28);border-radius:18px;overflow:hidden;">
        <tr>
          <td style="padding:26px 28px;text-align:center;background:linear-gradient(135deg,#1d222d,#0e1117);border-bottom:1px solid rgba(251,191,36,0.2);">
            <img src="https://www.promtale.com/assets/promtale-logo.jpg" alt="Promtale" style="height:48px;border-radius:8px;" />
            <h1 style="margin:14px 0 6px;font-size:22px;color:#fbbf24;">Promtale'e Hoş Geldin, {safe_name}!</h1>
            <p style="margin:0;font-size:13px;color:#cbd5e1;">Kullanıcı Adın: <strong style="color:#ffffff;">@{safe_uname}</strong> · <span style="color:#6ee7b7;font-weight:700;">5 Ücretsiz Hak Tanımlandı</span></p>
          </td>
        </tr>
        <tr>
          <td style="padding:24px 26px;">
            <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#e2e8f0;">
              Kameran karşısında kendi sesinle hikâyeni ve duygunu yaşatmaya hazırsın. İşte Promtale Stüdyo ile yapabileceklerin:
            </p>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td width="50%" style="padding:6px;vertical-align:top;">
                  <div style="padding:14px;background:#0b0e14;border:1px solid rgba(255,255,255,0.09);border-radius:12px;">
                    <div style="font-size:18px;margin-bottom:6px;">📜</div>
                    <div style="font-size:13px;font-weight:700;color:#fbbf24;margin-bottom:4px;">Akıllı Teleprompter</div>
                    <div style="font-size:12px;line-height:1.45;color:#94a3b8;">Giriş, gelişme, dörtlük ve sonuç bölümleriyle şiirler &amp; hayat dersleri üret veya kendi metnini oku.</div>
                  </div>
                </td>
                <td width="50%" style="padding:6px;vertical-align:top;">
                  <div style="padding:14px;background:#0b0e14;border:1px solid rgba(255,255,255,0.09);border-radius:12px;">
                    <div style="font-size:18px;margin-bottom:6px;">🎬</div>
                    <div style="font-size:13px;font-weight:700;color:#fbbf24;margin-bottom:4px;">Sinematik Arka Planlar</div>
                    <div style="font-size:12px;line-height:1.45;color:#94a3b8;">Renkli veya Siyah-Beyaz çekim yap; arka planı sil, bulanıklaştır, yeşil ekran, ofis ya da özel görsel seç.</div>
                  </div>
                </td>
              </tr>
              <tr>
                <td width="50%" style="padding:6px;vertical-align:top;">
                  <div style="padding:14px;background:#0b0e14;border:1px solid rgba(255,255,255,0.09);border-radius:12px;">
                    <div style="font-size:18px;margin-bottom:6px;">🎧</div>
                    <div style="font-size:13px;font-weight:700;color:#fbbf24;margin-bottom:4px;">Fon Müziği &amp; Ses Efekti</div>
                    <div style="font-size:12px;line-height:1.45;color:#94a3b8;">Huzurlu fon müzikleri seç veya kendi MP3/WAV dosyanı ekle; stüdyo ve şiir yankısı efektleriyle sesini güçlendir.</div>
                  </div>
                </td>
                <td width="50%" style="padding:6px;vertical-align:top;">
                  <div style="padding:14px;background:#0b0e14;border:1px solid rgba(255,255,255,0.09);border-radius:12px;">
                    <div style="font-size:18px;margin-bottom:6px;">🏆</div>
                    <div style="font-size:13px;font-weight:700;color:#fbbf24;margin-bottom:4px;">Ayın Şairi &amp; 1.000 ₺ Ödül</div>
                    <div style="font-size:12px;line-height:1.45;color:#94a3b8;">Videonu yarışma havuzuna gönder; her ay birinci olarak yıllık <strong>12.000 ₺'ye kadar</strong> kazanma şansı yakala!</div>
                  </div>
                </td>
              </tr>
            </table>
            <div style="margin-top:22px;text-align:center;">
              <a href="https://www.promtale.com/index.html" style="display:inline-block;padding:13px 28px;background:#fbbf24;color:#0b0c10;text-decoration:none;font-weight:800;font-size:14px;border-radius:10px;">
                ▶ Stüdyoyu Aç ve Kayda Başla
              </a>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 26px;text-align:center;background:#0b0e14;border-top:1px solid rgba(255,255,255,0.07);font-size:11px;color:#64748b;">
            © 2026 Promtale — Your Story. Your Voice. · <a href="https://www.promtale.com" style="color:#fbbf24;text-decoration:none;">www.promtale.com</a>
          </td>
        </tr>
      </table>
    </div>
    """
    return send_email(to_email, subject, html_body, text_body)


def _iyzico_configured() -> bool:
    return bool(os.environ.get("IYZICO_API_KEY") and os.environ.get("IYZICO_SECRET_KEY"))


def _iyzico_post(uri_path: str, payload: dict) -> dict:
    api_key = os.environ.get("IYZICO_API_KEY", "").strip()
    secret_key = os.environ.get("IYZICO_SECRET_KEY", "").strip()
    base_url = os.environ.get("IYZICO_BASE_URL", "https://api.iyzipay.com").rstrip("/")
    random_key = secrets.token_hex(8)
    body_str = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
    sig_input = f"{random_key}{uri_path}{body_str}".encode("utf-8")
    signature = hmac.new(secret_key.encode("utf-8"), sig_input, hashlib.sha256).hexdigest()
    auth_raw = f"apiKey:{api_key}&randomKey:{random_key}&signature:{signature}"
    auth_b64 = base64.b64encode(auth_raw.encode("utf-8")).decode("ascii")

    req = urllib.request.Request(
        f"{base_url}{uri_path}",
        data=body_str.encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": f"IYZWSv2 {auth_b64}",
            "x-iyzi-rnd": random_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


class StudioHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, status: int, payload: dict, extra_headers: list[tuple[str, str]] | None = None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return None

    def _get_session_token(self) -> str | None:
        raw_cookie = self.headers.get("Cookie")
        if not raw_cookie:
            return None
        jar = cookies.SimpleCookie()
        jar.load(raw_cookie)
        morsel = jar.get(SESSION_COOKIE)
        return morsel.value if morsel else None

    def _get_current_user(self) -> dict | None:
        token = self._get_session_token()
        if not token:
            return None
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                """
                SELECT u.id, u.name, u.email, u.plan, u.free_credits, u.plan_expires_at,
                       u.is_admin, u.bio, u.avatar_data, u.username, u.phone, u.country, u.city
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token = ?
                """,
                (token,),
            ).fetchone()
        if not row:
            return None
        return {
            "id": row[0],
            "name": row[1],
            "email": row[2],
            "plan": row[3],
            "free_credits": row[4],
            "plan_expires_at": row[5],
            "is_admin": bool(row[6]),
            "bio": row[7] or "",
            "avatar_data": row[8] or "",
            "username": row[9] or f"uye_{row[0]}",
            "phone": row[10] or "",
            "country": row[11] or "",
            "city": row[12] or "",
        }

    def _get_settings(self) -> dict:
        with sqlite3.connect(DB_PATH) as conn:
            rows = conn.execute("SELECT key, value FROM settings").fetchall()
        return {k: v for k, v in rows}

    def _require_admin(self) -> dict | None:
        user = self._get_current_user()
        if not user or not user.get("is_admin"):
            self._send_json(403, {"error": "Bu işlem için yönetici (Admin) yetkisi gerekiyor."})
            return None
        return user

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/health":
            self._send_json(200, {"ok": True})
            return
        if path == "/api/me":
            user = self._get_current_user()
            if not user:
                self._send_json(401, {"error": "Oturum bulunamadı."})
                return
            self._send_json(200, {"user": user})
            return
        if path == "/api/plans-config":
            cfg = self._get_settings()
            cfg["iyzico_enabled"] = _iyzico_configured()
            self._send_json(200, {"settings": cfg})
            return
        if path == "/api/username-check":
            self._handle_username_check()
            return
        if path == "/api/contests":
            self._handle_get_contests()
            return
        if path == "/api/admin/overview":
            if not self._require_admin():
                return
            self._handle_admin_overview()
            return
        if path == "/":
            self._serve_full_file(ROOT / "landing.html")
            return
        if self._try_serve_range(path):
            return
        if path.startswith("/uploads/contests/"):
            fs_path = self._resolve_contest_upload(path)
            if fs_path and fs_path.is_file():
                self._serve_full_file(fs_path)
                return
        super().do_GET()

    def _resolve_contest_upload(self, url_path: str) -> Path | None:
        rel = url_path[len("/uploads/contests/"):].lstrip("/")
        if not rel or "/" in rel or "\\" in rel or ".." in rel:
            return None
        return CONTEST_UPLOADS_DIR / rel

    def _serve_full_file(self, fs_path: Path):
        size = fs_path.stat().st_size
        ctype = self.guess_type(str(fs_path))
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(size))
        self.end_headers()
        with open(fs_path, "rb") as f:
            while True:
                chunk = f.read(65536)
                if not chunk:
                    break
                self.wfile.write(chunk)

    def _try_serve_range(self, url_path: str) -> bool:
        range_header = self.headers.get("Range")
        if not range_header or not range_header.startswith("bytes="):
            return False
        if url_path.startswith("/uploads/contests/"):
            fs_path = self._resolve_contest_upload(url_path)
        else:
            fs_path = Path(self.translate_path(url_path))
        if not fs_path or not fs_path.is_file():
            return False
        size = fs_path.stat().st_size
        spec = range_header.split("=", 1)[1].split(",", 1)[0].strip()
        if "-" not in spec:
            return False
        start_s, end_s = spec.split("-", 1)
        try:
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else size - 1
        except ValueError:
            return False
        if start < 0 or end >= size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.end_headers()
            return True
        length = end - start + 1
        ctype = self.guess_type(str(fs_path))
        self.send_response(206)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(length))
        self.end_headers()
        with open(fs_path, "rb") as f:
            f.seek(start)
            remaining = length
            while remaining > 0:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                self.wfile.write(chunk)
                remaining -= len(chunk)
        return True

    def do_POST(self):
        path = self.path.split("?")[0]
        if path == "/api/register":
            self._handle_register()
        elif path == "/api/verify-email":
            self._handle_verify_email()
        elif path == "/api/resend-verification":
            self._handle_resend_verification()
        elif path == "/api/login":
            self._handle_login()
        elif path == "/api/logout":
            self._handle_logout()
        elif path == "/api/consume-credit":
            self._handle_consume_credit()
        elif path == "/api/upgrade":
            self._handle_upgrade()
        elif path == "/api/payments/iyzico/checkout":
            self._handle_iyzico_checkout()
        elif path == "/api/payments/iyzico/callback":
            self._handle_iyzico_callback()
        elif path == "/api/billing/google-play/verify":
            self._handle_google_play_verify()
        elif path == "/api/profile/update":
            self._handle_profile_update()
        elif path == "/api/profile/change-password":
            self._handle_profile_change_password()
        elif path == "/api/contests/submit":
            self._handle_contest_submit()
        elif path == "/api/contests/vote":
            self._handle_contest_vote()
        elif path == "/api/contests/delete-own":
            self._handle_contest_delete_own()
        elif path == "/api/contact":
            self._handle_contact_submit()
        elif path == "/api/admin/contests/create":
            if not self._require_admin():
                return
            self._handle_admin_contest_create()
        elif path == "/api/admin/contests/toggle":
            if not self._require_admin():
                return
            self._handle_admin_contest_toggle()
        elif path == "/api/admin/contests/delete-entry":
            if not self._require_admin():
                return
            self._handle_admin_contest_delete_entry()
        elif path == "/api/admin/users/update":
            if not self._require_admin():
                return
            self._handle_admin_user_update()
        elif path == "/api/admin/settings":
            if not self._require_admin():
                return
            self._handle_admin_settings()
        elif path == "/api/admin/change-credentials":
            admin = self._require_admin()
            if not admin:
                return
            self._handle_admin_change_credentials(admin)
        else:
            self._send_json(404, {"error": "Bilinmeyen endpoint."})

    def _handle_profile_change_password(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Şifre değiştirmek için önce giriş yapın."})
            return
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        current_pw = data.get("current_password") or ""
        new_pw = data.get("new_password") or ""
        confirm_pw = data.get("confirm_password") or ""

        if not current_pw or not new_pw:
            self._send_json(400, {"error": "Lütfen mevcut şifrenizi ve yeni şifrenizi girin."})
            return
        if len(new_pw) < 6:
            self._send_json(400, {"error": "Yeni şifre en az 6 karakter olmalıdır."})
            return
        if new_pw != confirm_pw:
            self._send_json(400, {"error": "Yeni şifreler birbiriyle eşleşmiyor."})
            return

        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
            if not row or not verify_password(current_pw, row[0]):
                self._send_json(401, {"error": "Mevcut şifreniz hatalı."})
                return
            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (hash_password(new_pw), user["id"]),
            )
            conn.commit()
        self._send_json(200, {"ok": True, "message": "Şifreniz başarıyla güncellendi."})

    def _handle_admin_change_credentials(self, admin: dict):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return
        new_email = (data.get("email") or admin["email"]).strip().lower()
        new_pw = data.get("password") or ""
        if "@" not in new_email or "." not in new_email.split("@")[-1]:
            self._send_json(400, {"error": "Geçerli bir e-posta adresi girin."})
            return
        if new_pw and len(new_pw) < 6:
            self._send_json(400, {"error": "Şifre en az 6 karakter olmalıdır."})
            return
        try:
            with sqlite3.connect(DB_PATH) as conn:
                if new_pw:
                    conn.execute(
                        "UPDATE users SET email = ?, password_hash = ? WHERE id = ?",
                        (new_email, hash_password(new_pw), admin["id"]),
                    )
                else:
                    conn.execute("UPDATE users SET email = ? WHERE id = ?", (new_email, admin["id"]))
                conn.commit()
        except sqlite3.IntegrityError:
            self._send_json(409, {"error": "Bu e-posta adresi başka bir hesapta kullanılıyor."})
            return
        self._send_json(200, {"ok": True, "email": new_email})

    def _handle_register(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return

        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip().lower()
        password = data.get("password") or ""

        if len(name) < 2:
            self._send_json(400, {"error": "Lütfen en az 2 karakterlik ad soyad girin."})
            return
        if "@" not in email or "." not in email.split("@")[-1]:
            self._send_json(400, {"error": "Lütfen geçerli bir e-posta adresi girin."})
            return
        if len(password) < 6:
            self._send_json(400, {"error": "Şifre en az 6 karakter olmalıdır."})
            return

        settings = self._get_settings()
        default_credits = int(settings.get("free_credits_default", DEFAULT_FREE_CREDITS))
        pw_hash = hash_password(password)
        verify_code = f"{secrets.randbelow(900000) + 100000}"
        verify_expires = (datetime.now(timezone.utc) + timedelta(minutes=15)).strftime("%Y-%m-%d %H:%M:%S")

        with sqlite3.connect(DB_PATH) as conn:
            existing = conn.execute(
                "SELECT id, email_verified, username FROM users WHERE LOWER(email) = ?",
                (email,),
            ).fetchone()
            if existing and existing[1] == 1:
                self._send_json(409, {"error": "Bu e-posta adresi ile zaten doğrulanmış bir hesap var."})
                return
            if existing and existing[1] == 0:
                user_id = existing[0]
                auto_username = existing[2] or f"uye_{user_id}"
                conn.execute(
                    """
                    UPDATE users
                    SET name = ?, password_hash = ?, verify_code = ?, verify_code_expires = ?
                    WHERE id = ?
                    """,
                    (name, pw_hash, verify_code, verify_expires, user_id),
                )
                conn.commit()
            else:
                cur = conn.execute(
                    """
                    INSERT INTO users (name, email, password_hash, plan, free_credits, email_verified, verify_code, verify_code_expires)
                    VALUES (?, ?, ?, 'free', ?, 0, ?, ?)
                    """,
                    (name, email, pw_hash, default_credits, verify_code, verify_expires),
                )
                user_id = cur.lastrowid
                base = re.sub(r"[^a-z0-9_]", "", name.lower().replace(" ", "_"))[:14] or "uye"
                auto_username = f"{base}_{user_id}"
                conn.execute("UPDATE users SET username = ? WHERE id = ?", (auto_username, user_id))
                conn.commit()

        smtp_ok, smtp_err = send_verification_email(email, name, verify_code)
        resp = {
            "requires_verification": True,
            "email": email,
            "smtp_sent": smtp_ok,
            "message": (
                f"{email} adresine 6 haneli doğrulama kodu gönderildi."
                if smtp_ok
                else "Doğrulama kodu oluşturuldu (SMTP henüz tanımlı değil)."
            ),
        }
        if not _smtp_is_configured():
            resp["dev_code"] = verify_code
        self._send_json(201, resp)

    def _handle_verify_email(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return
        email = (data.get("email") or "").strip().lower()
        code = (data.get("code") or "").strip()
        if not email or not code:
            self._send_json(400, {"error": "Lütfen e-posta ve 6 haneli doğrulama kodunu girin."})
            return

        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                """
                SELECT id, name, email, plan, free_credits, plan_expires_at, is_admin,
                       bio, avatar_data, username, phone, country, city,
                       email_verified, verify_code, verify_code_expires
                FROM users
                WHERE LOWER(email) = ?
                LIMIT 1
                """,
                (email,),
            ).fetchone()
            if not row:
                self._send_json(404, {"error": "Bu e-posta adresiyle kayıtlı kullanıcı bulunamadı."})
                return
            if row[13] == 1:
                self._send_json(400, {"error": "Bu hesap zaten doğrulanmış. Giriş yapabilirsiniz."})
                return
            if (row[14] or "") != code:
                self._send_json(400, {"error": "Doğrulama kodu hatalı."})
                return
            exp_str = row[15] or ""
            if exp_str:
                try:
                    exp_dt = datetime.strptime(exp_str, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
                    if datetime.now(timezone.utc) > exp_dt:
                        self._send_json(400, {"error": "Doğrulama kodunun süresi dolmuş. Yeni kod isteyin."})
                        return
                except ValueError:
                    pass

            conn.execute(
                "UPDATE users SET email_verified = 1, verify_code = '', verify_code_expires = '' WHERE id = ?",
                (row[0],),
            )
            token = secrets.token_urlsafe(32)
            conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, row[0]))
            conn.commit()

        threading.Thread(
            target=send_welcome_email,
            args=(row[2], row[1], row[9] or f"uye_{row[0]}"),
            daemon=True,
        ).start()

        cookie_header = f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000"
        self._send_json(
            200,
            {
                "user": {
                    "id": row[0],
                    "name": row[1],
                    "email": row[2],
                    "plan": row[3],
                    "free_credits": row[4],
                    "plan_expires_at": row[5],
                    "is_admin": bool(row[6]),
                    "bio": row[7] or "",
                    "avatar_data": row[8] or "",
                    "username": row[9] or f"uye_{row[0]}",
                    "phone": row[10] or "",
                    "country": row[11] or "",
                    "city": row[12] or "",
                }
            },
            extra_headers=[("Set-Cookie", cookie_header)],
        )

    def _handle_resend_verification(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return
        email = (data.get("email") or "").strip().lower()
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                "SELECT id, name, email_verified FROM users WHERE LOWER(email) = ? LIMIT 1",
                (email,),
            ).fetchone()
            if not row:
                self._send_json(404, {"error": "Kullanıcı bulunamadı."})
                return
            if row[2] == 1:
                self._send_json(400, {"error": "Bu hesap zaten doğrulanmış."})
                return
            verify_code = f"{secrets.randbelow(900000) + 100000}"
            verify_expires = (datetime.now(timezone.utc) + timedelta(minutes=15)).strftime("%Y-%m-%d %H:%M:%S")
            conn.execute(
                "UPDATE users SET verify_code = ?, verify_code_expires = ? WHERE id = ?",
                (verify_code, verify_expires, row[0]),
            )
            conn.commit()
        smtp_ok, _ = send_verification_email(email, row[1], verify_code)
        resp = {
            "ok": True,
            "smtp_sent": smtp_ok,
            "message": f"{email} adresine yeni doğrulama kodu gönderildi." if smtp_ok else "Yeni doğrulama kodu oluşturuldu.",
        }
        if not _smtp_is_configured():
            resp["dev_code"] = verify_code
        self._send_json(200, resp)

    def _handle_login(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return

        identifier = (data.get("email") or "").strip().lower()
        username_id = identifier.lstrip("@")
        password = data.get("password") or ""

        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                """
                SELECT id, name, email, password_hash, plan, free_credits, plan_expires_at,
                       is_admin, bio, avatar_data, username, phone, country, city, email_verified
                FROM users
                WHERE LOWER(email) = ? OR (username != '' AND LOWER(username) = ?)
                LIMIT 1
                """,
                (identifier, username_id),
            ).fetchone()

            if not row or not verify_password(password, row[3]):
                self._send_json(401, {"error": "E-posta/kullanıcı adı veya şifre hatalı."})
                return

            if row[14] == 0:
                self._send_json(
                    403,
                    {
                        "error": "Lütfen önce e-posta adresinize gönderilen 6 haneli doğrulama kodunu girin.",
                        "requires_verification": True,
                        "email": row[2],
                    },
                )
                return

            token = secrets.token_urlsafe(32)
            conn.execute("INSERT INTO sessions (token, user_id) VALUES (?, ?)", (token, row[0]))
            conn.commit()

        cookie_header = f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000"
        self._send_json(
            200,
            {
                "user": {
                    "id": row[0],
                    "name": row[1],
                    "email": row[2],
                    "plan": row[4],
                    "free_credits": row[5],
                    "plan_expires_at": row[6],
                    "is_admin": bool(row[7]),
                    "bio": row[8] or "",
                    "avatar_data": row[9] or "",
                    "username": row[10] or f"uye_{row[0]}",
                    "phone": row[11] or "",
                    "country": row[12] or "",
                    "city": row[13] or "",
                }
            },
            extra_headers=[("Set-Cookie", cookie_header)],
        )

    def _handle_logout(self):
        token = self._get_session_token()
        if token:
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                conn.commit()
        clear_cookie = f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
        self._send_json(200, {"ok": True}, extra_headers=[("Set-Cookie", clear_cookie)])

    def _handle_consume_credit(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Oturum bulunamadı."})
            return

        if user["plan"] == "annual":
            self._send_json(200, {"user": user})
            return

        if user["free_credits"] <= 0:
            self._send_json(
                402,
                {"error": "Ücretsiz kullanım hakkınız doldu. Sınırsız kullanım için Yıllık Pakete geçin."},
            )
            return

        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET free_credits = free_credits - 1 WHERE id = ? AND free_credits > 0",
                (user["id"],),
            )
            conn.commit()
        updated = self._get_current_user()
        self._send_json(200, {"user": updated})

    def _handle_iyzico_checkout(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Ödeme yapmak için önce giriş yapın."})
            return
        if not _iyzico_configured():
            self._send_json(
                503,
                {"error": "iyzico API anahtarları henüz sunucuda tanımlanmadı (IYZICO_API_KEY / IYZICO_SECRET_KEY)."},
            )
            return

        settings = self._get_settings()
        price_tl = str(settings.get("annual_price_tl", "749")).strip() or "749"
        public_url = os.environ.get("PROMTALE_PUBLIC_URL", "").rstrip("/")
        if not public_url:
            host = self.headers.get("Host", "www.promtale.com")
            proto = self.headers.get("X-Forwarded-Proto", "https" if "promtale.com" in host else "http")
            public_url = f"{proto}://{host}"

        full_name = (user.get("name") or "Promtale Üyesi").strip()
        parts = full_name.split(None, 1)
        first_name = parts[0] if parts else "Promtale"
        last_name = parts[1] if len(parts) > 1 else "Üyesi"
        client_ip = (self.headers.get("X-Forwarded-For") or self.client_address[0] or "127.0.0.1").split(",")[0].strip()
        conv_id = f"pt_{user['id']}_{secrets.token_hex(6)}"

        payload = {
            "locale": "tr",
            "conversationId": conv_id,
            "price": price_tl,
            "paidPrice": price_tl,
            "currency": "TRY",
            "basketId": f"promtale_annual_{user['id']}_{secrets.token_hex(4)}",
            "paymentGroup": "SUBSCRIPTION",
            "callbackUrl": f"{public_url}/api/payments/iyzico/callback?uid={user['id']}",
            "enabledInstallments": [1, 2, 3, 6],
            "buyer": {
                "id": f"PT{user['id']}",
                "name": first_name,
                "surname": last_name,
                "gsmNumber": (user.get("phone") or "+905000000000")[:20],
                "email": user["email"],
                "identityNumber": "11111111111",
                "registrationAddress": f"{user.get('city') or 'İstanbul'}, {user.get('country') or 'Türkiye'}",
                "ip": client_ip,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
            },
            "shippingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "billingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "basketItems": [
                {
                    "id": "PROMTALE_ANNUAL_PRO",
                    "name": "Promtale Yıllık Pro Paket (1 Yıl)",
                    "category1": "Dijital Üyelik",
                    "itemType": "VIRTUAL",
                    "price": price_tl,
                }
            ],
        }
        try:
            res = _iyzico_post("/payment/iyzipos/checkoutform/initialize/auth/ecom", payload)
        except Exception as exc:
            self._send_json(502, {"error": f"iyzico bağlantısı kurulamadı: {exc}"})
            return

        if res.get("status") != "success":
            self._send_json(400, {"error": res.get("errorMessage") or "iyzico ödeme formu başlatılamadı."})
            return

        self._send_json(
            200,
            {
                "paymentPageUrl": res.get("paymentPageUrl", ""),
                "checkoutFormContent": res.get("checkoutFormContent", ""),
                "token": res.get("token", ""),
            },
        )

    def _send_html_redirect(self, target_url: str):
        body = (
            f'<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">'
            f'<meta http-equiv="refresh" content="0;url={html.escape(target_url)}">'
            f'</head><body><script>window.location.replace({json.dumps(target_url)});</script></body></html>'
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_iyzico_callback(self):
        from urllib.parse import parse_qs, urlparse, quote

        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length).decode("utf-8", errors="ignore") if length > 0 else ""
        form = parse_qs(raw)
        qs = parse_qs(urlparse(self.path).query)
        token = (form.get("token", [""])[0] or qs.get("token", [""])[0] or "").strip()
        uid_str = (qs.get("uid", [""])[0] or "").strip()

        if not token or not _iyzico_configured():
            self._send_html_redirect("/index.html?payment=failed&reason=missing_token")
            return

        try:
            detail = _iyzico_post(
                "/payment/iyzipos/checkoutform/auth/ecom/detail",
                {"locale": "tr", "token": token},
            )
        except Exception:
            self._send_html_redirect("/index.html?payment=failed&reason=verify_error")
            return

        if detail.get("status") != "success" or detail.get("paymentStatus") != "SUCCESS":
            msg = quote((detail.get("errorMessage") or "Ödeme tamamlanamadı.")[:120])
            self._send_html_redirect(f"/index.html?payment=failed&reason={msg}")
            return

        user_id = None
        if uid_str.isdigit():
            user_id = int(uid_str)
        else:
            basket_id = detail.get("basketId") or ""
            m = re.match(r"promtale_annual_(\d+)_", basket_id)
            if m:
                user_id = int(m.group(1))

        if not user_id:
            self._send_html_redirect("/index.html?payment=failed&reason=user_not_found")
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                (expires_at, user_id),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO subscriptions (user_id, product_id, purchase_token, provider, status, expires_at)
                VALUES (?, 'promtale_annual_749', ?, 'iyzico', 'ACTIVE', ?)
                """,
                (user_id, token, expires_at),
            )
            conn.commit()
        self._send_html_redirect("/index.html?payment=success")

    def _handle_username_check(self):
        from urllib.parse import parse_qs, urlparse
        qs = parse_qs(urlparse(self.path).query)
        raw = (qs.get("username", [""])[0] or "").strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", raw):
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir.",
                },
            )
            return
        user = self._get_current_user()
        uid = user["id"] if user else -1
        with sqlite3.connect(DB_PATH) as conn:
            taken = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (raw, uid),
            ).fetchone()
        if taken:
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.",
                },
            )
            return
        self._send_json(
            200,
            {
                "available": True,
                "username": raw,
                "message": "Kullanıcı adı uygun (Sistem onaylı).",
            },
        )

    def _handle_profile_update(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Profil güncellemek için önce giriş yapın."})
            return

        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return

        name = (data.get("name") or user["name"]).strip()
        if len(name) < 2:
            self._send_json(400, {"error": "Ad Soyad en az 2 karakter olmalıdır."})
            return

        raw_username = (data.get("username") if data.get("username") is not None else user.get("username", ""))
        username = raw_username.strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", username):
            self._send_json(
                400,
                {"error": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir."},
            )
            return

        email = (data.get("email") if data.get("email") is not None else user["email"]).strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            self._send_json(400, {"error": "Lütfen geçerli bir e-posta adresi girin."})
            return

        phone = (data.get("phone") if data.get("phone") is not None else user.get("phone", "")).strip()[:30]
        country = (data.get("country") if data.get("country") is not None else user.get("country", "")).strip()[:60]
        city = (data.get("city") if data.get("city") is not None else user.get("city", "")).strip()[:60]
        bio = (data.get("bio") or "").strip()[:300]
        avatar_data = (data.get("avatar_data") or "")[:300_000]

        with sqlite3.connect(DB_PATH) as conn:
            taken_un = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (username, user["id"]),
            ).fetchone()
            if taken_un:
                self._send_json(409, {"error": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor."})
                return

            taken_em = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(email) = LOWER(?) AND id != ? LIMIT 1",
                (email, user["id"]),
            ).fetchone()
            if taken_em:
                self._send_json(409, {"error": "Bu e-posta adresi başka bir hesapta kayıtlı."})
                return

            conn.execute(
                """
                UPDATE users
                SET name = ?, username = ?, email = ?, phone = ?, country = ?, city = ?, bio = ?, avatar_data = ?
                WHERE id = ?
                """,
                (name, username, email, phone, country, city, bio, avatar_data, user["id"]),
            )
            conn.commit()
        self._send_json(200, {"user": self._get_current_user()})

    def _get_voter_key(self) -> str:
        user = self._get_current_user()
        if user:
            return f"user:{user['id']}"
        token = self._get_session_token()
        if token:
            return f"sess:{token}"
        client_ip = self.client_address[0] if self.client_address else "local"
        return f"ip:{client_ip}"

    def _handle_get_contests(self):
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            contests = [
                {
                    "id": r[0],
                    "title": r[1],
                    "period_type": r[2],
                    "theme": r[3],
                    "status": r[4],
                    "created_at": r[5],
                }
                for r in conn.execute(
                    "SELECT id, title, period_type, theme, status, created_at FROM contests ORDER BY id DESC"
                ).fetchall()
            ]
            voted_ids = {
                r[0]
                for r in conn.execute(
                    "SELECT entry_id FROM contest_votes WHERE voter_key = ?",
                    (voter_key,),
                ).fetchall()
            }
            entries = [
                {
                    "id": r[0],
                    "contest_id": r[1],
                    "user_id": r[2],
                    "author_name": r[3],
                    "author_avatar": r[4] or "",
                    "title": r[5],
                    "video_url": f"/uploads/contests/{r[6]}",
                    "duration_sec": r[7],
                    "votes_count": r[8],
                    "created_at": r[9],
                    "has_voted": r[0] in voted_ids,
                    "is_owner": r[10] == voter_key,
                }
                for r in conn.execute(
                    """
                    SELECT id, contest_id, user_id, author_name, author_avatar, title,
                           video_filename, duration_sec, votes_count, created_at, submitter_key
                    FROM contest_entries
                    ORDER BY votes_count DESC, id DESC
                    """
                ).fetchall()
            ]

            weekly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                JOIN contests c ON c.id = e.contest_id
                WHERE c.period_type = 'weekly'
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()
            monthly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()

            # Ayın 1., 2., 3. ve 4. haftasına göre otomatik sıralama
            weekly_buckets = {1: [], 2: [], 3: [], 4: []}
            for ent in entries:
                # created_at format: YYYY-MM-DD HH:MM:SS
                try:
                    day = int((ent["created_at"] or "2026-01-01")[8:10])
                except ValueError:
                    day = 1
                week_num = min(4, max(1, (day - 1) // 7 + 1))
                weekly_buckets[week_num].append(ent)

            weekly_rankings = [
                {
                    "week": w,
                    "label": f"{w}. Hafta",
                    "winner": weekly_buckets[w][0] if weekly_buckets[w] else None,
                    "entries": weekly_buckets[w],
                }
                for w in (1, 2, 3, 4)
            ]

            recent_sub = conn.execute(
                """
                SELECT created_at FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                ORDER BY id DESC LIMIT 1
                """,
                (voter_key,),
            ).fetchone()

        self._send_json(
            200,
            {
                "contests": contests,
                "entries": entries,
                "can_submit_this_week": recent_sub is None,
                "weekly_rankings": weekly_rankings,
                "leaders": {
                    "weekly": (
                        {
                            "author_name": weekly_leader[0],
                            "author_avatar": weekly_leader[1] or "",
                            "title": weekly_leader[2],
                            "votes": weekly_leader[3],
                            "video_url": f"/uploads/contests/{weekly_leader[4]}",
                        }
                        if weekly_leader
                        else None
                    ),
                    "monthly": (
                        {
                            "author_name": monthly_leader[0],
                            "author_avatar": monthly_leader[1] or "",
                            "title": monthly_leader[2],
                            "votes": monthly_leader[3],
                            "video_url": f"/uploads/contests/{monthly_leader[4]}",
                        }
                        if monthly_leader
                        else None
                    ),
                },
            },
        )

    def _handle_contest_submit(self):
        user = self._get_current_user()
        if not user or user.get("plan") != "annual":
            self._send_json(
                403,
                {"error": "Yarışmaya video gönderme hakkı Yıllık Pro paketine özeldir. Paketinizi yükseltip katılabilirsiniz."},
            )
            return

        submitter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            recent = conn.execute(
                """
                SELECT id FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                LIMIT 1
                """,
                (submitter_key,),
            ).fetchone()
            if recent:
                self._send_json(
                    429,
                    {"error": "Haftada yalnızca 1 video gönderme hakkınız vardır. Gelecek hafta tekrar katılabilirsiniz."},
                )
                return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 50 * 1024 * 1024:
            self._send_json(400, {"error": "Geçersiz video boyutu (maksimum 50 MB)."})
            return

        contest_id = int(self.headers.get("X-Contest-Id", "1") or "1")
        raw_title = self.headers.get("X-Video-Title", "Promtale Yarışma Videosu")
        try:
            from urllib.parse import unquote
            title = unquote(raw_title).strip()[:120] or "Promtale Yarışma Videosu"
            author_override = unquote(self.headers.get("X-Author-Name", "")).strip()[:60]
        except Exception:
            title = "Promtale Yarışma Videosu"
            author_override = ""
        duration_sec = int(self.headers.get("X-Duration-Sec", "0") or "0")

        author_name = user["name"]
        author_avatar = user["avatar_data"]
        user_id = user["id"]

        video_bytes = self.rfile.read(length)
        filename = f"entry_{secrets.token_hex(8)}.webm"
        file_path = CONTEST_UPLOADS_DIR / filename
        file_path.write_bytes(video_bytes)

        with sqlite3.connect(DB_PATH) as conn:
            contest = conn.execute("SELECT status FROM contests WHERE id = ?", (contest_id,)).fetchone()
            if not contest or contest[0] != "active":
                file_path.unlink(missing_ok=True)
                self._send_json(400, {"error": "Seçilen yarışma aktif değil."})
                return
            cur = conn.execute(
                """
                INSERT INTO contest_entries
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, video_filename, duration_sec)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, filename, duration_sec),
            )
            entry_id = cur.lastrowid
            conn.commit()

        self._send_json(201, {"entry_id": entry_id, "video_url": f"/uploads/contests/{filename}"})

    def _handle_contest_vote(self):
        data = self._read_json()
        if not data or not data.get("entry_id"):
            self._send_json(400, {"error": "entry_id gerekli."})
            return

        entry_id = int(data["entry_id"])
        voter_key = self._get_voter_key()

        with sqlite3.connect(DB_PATH) as conn:
            exists = conn.execute("SELECT id FROM contest_entries WHERE id = ?", (entry_id,)).fetchone()
            if not exists:
                self._send_json(404, {"error": "Video bulunamadı."})
                return

            already = conn.execute(
                """
                SELECT id FROM contest_votes
                WHERE entry_id = ? AND voter_key = ?
                  AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
                """,
                (entry_id, voter_key),
            ).fetchone()
            if already:
                self._send_json(
                    409,
                    {"error": "Bu ay bu videoya zaten oy verdiniz. Aynı videoya ayda sadece 1 kez oy verebilirsiniz."},
                )
                return

            conn.execute(
                "INSERT INTO contest_votes (entry_id, voter_key) VALUES (?, ?)",
                (entry_id, voter_key),
            )
            conn.execute(
                "UPDATE contest_entries SET votes_count = votes_count + 1 WHERE id = ?",
                (entry_id,),
            )
            voted = True
            conn.commit()
            new_count = conn.execute(
                "SELECT votes_count FROM contest_entries WHERE id = ?", (entry_id,)
            ).fetchone()[0]

        self._send_json(200, {"voted": voted, "votes_count": new_count})

    def _handle_contest_delete_own(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                "SELECT submitter_key, video_filename FROM contest_entries WHERE id = ?",
                (eid,),
            ).fetchone()
            if not row:
                self._send_json(404, {"error": "Yarışma videosu bulunamadı."})
                return
            if row[0] != voter_key:
                self._send_json(403, {"error": "Sadece kendi gönderdiğiniz şiiri/videoyu silebilirsiniz."})
                return
            (CONTEST_UPLOADS_DIR / row[1]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_create(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        title = (data.get("title") or "").strip()
        period_type = data.get("period_type", "weekly")
        theme = (data.get("theme") or "Serbest").strip()
        if len(title) < 3 or period_type not in ("weekly", "monthly"):
            self._send_json(400, {"error": "Geçerli bir başlık ve dönem (weekly/monthly) girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            cur = conn.execute(
                "INSERT INTO contests (title, period_type, theme, status) VALUES (?, ?, ?, 'active')",
                (title, period_type, theme),
            )
            conn.commit()
            cid = cur.lastrowid
        self._send_json(201, {"contest_id": cid})

    def _handle_admin_contest_toggle(self):
        data = self._read_json()
        cid = int((data or {}).get("contest_id") or 0)
        status = (data or {}).get("status", "closed")
        if not cid or status not in ("active", "closed"):
            self._send_json(400, {"error": "Geçersiz parametre."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("UPDATE contests SET status = ? WHERE id = ?", (status, cid))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_delete_entry(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute("SELECT video_filename FROM contest_entries WHERE id = ?", (eid,)).fetchone()
            if row:
                (CONTEST_UPLOADS_DIR / row[0]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _verify_with_google_play_api(self, purchase_token: str) -> tuple[bool, str | None, str]:
        """Google Play Developer API subscriptionsv2 doğrulaması."""
        access_token = os.environ.get("GOOGLE_PLAY_ACCESS_TOKEN", "").strip()
        if not access_token:
            return False, None, "GOOGLE_PLAY_ACCESS_TOKEN tanımlı değil."

        url = (
            f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"
            f"{GOOGLE_PLAY_PACKAGE_NAME}/purchases/subscriptionsv2/tokens/{purchase_token}"
        )
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {access_token}"})
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return False, None, f"Google Play API hatası: HTTP {exc.code}"
        except Exception as exc:
            return False, None, f"Google Play bağlantı hatası: {exc}"

        sub_state = data.get("subscriptionState", "")
        if sub_state != "SUBSCRIPTION_STATE_ACTIVE":
            return False, None, f"Abonelik aktif değil ({sub_state})."

        line_items = data.get("lineItems") or []
        expiry_raw = line_items[0].get("expiryTime") if line_items else None
        expires_at = expiry_raw[:10] if expiry_raw else None
        return True, expires_at, "ok"

    def _handle_google_play_verify(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Satın alma doğrulaması için önce giriş yapın."})
            return

        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return

        product_id = (data.get("product_id") or "").strip()
        purchase_token = (data.get("purchase_token") or "").strip()
        is_sandbox = bool(data.get("sandbox", False))

        if product_id != GOOGLE_PLAY_PRODUCT_ID:
            self._send_json(400, {"error": "Geçersiz ürün kimliği."})
            return
        if not purchase_token:
            self._send_json(400, {"error": "purchase_token eksik."})
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")

        if BILLING_MODE == "production" or (not is_sandbox and os.environ.get("GOOGLE_PLAY_ACCESS_TOKEN")):
            ok, api_expiry, msg = self._verify_with_google_play_api(purchase_token)
            if not ok:
                self._send_json(403, {"error": msg})
                return
            if api_expiry:
                expires_at = api_expiry
        elif BILLING_MODE == "production" and is_sandbox:
            self._send_json(403, {"error": "Üretim modunda sandbox satın alma kabul edilmez."})
            return

        try:
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute(
                    """
                    INSERT INTO subscriptions (user_id, product_id, purchase_token, provider, status, expires_at)
                    VALUES (?, ?, ?, 'google_play', 'active', ?)
                    """,
                    (user["id"], product_id, purchase_token, expires_at),
                )
                conn.execute(
                    "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                    (expires_at, user["id"]),
                )
                conn.commit()
        except sqlite3.IntegrityError:
            self._send_json(409, {"error": "Bu satın alma fişi (purchase_token) zaten kullanılmış."})
            return

        updated = self._get_current_user()
        self._send_json(200, {"user": updated})

    def _handle_iyzico_checkout(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Ödeme yapmak için önce giriş yapın."})
            return
        if not _iyzico_configured():
            self._send_json(
                503,
                {"error": "iyzico API anahtarları henüz sunucuda tanımlanmadı (IYZICO_API_KEY / IYZICO_SECRET_KEY)."},
            )
            return

        settings = self._get_settings()
        price_tl = str(settings.get("annual_price_tl", "749")).strip() or "749"
        public_url = os.environ.get("PROMTALE_PUBLIC_URL", "").rstrip("/")
        if not public_url:
            host = self.headers.get("Host", "www.promtale.com")
            proto = self.headers.get("X-Forwarded-Proto", "https" if "promtale.com" in host else "http")
            public_url = f"{proto}://{host}"

        full_name = (user.get("name") or "Promtale Üyesi").strip()
        parts = full_name.split(None, 1)
        first_name = parts[0] if parts else "Promtale"
        last_name = parts[1] if len(parts) > 1 else "Üyesi"
        client_ip = (self.headers.get("X-Forwarded-For") or self.client_address[0] or "127.0.0.1").split(",")[0].strip()
        conv_id = f"pt_{user['id']}_{secrets.token_hex(6)}"

        payload = {
            "locale": "tr",
            "conversationId": conv_id,
            "price": price_tl,
            "paidPrice": price_tl,
            "currency": "TRY",
            "basketId": f"promtale_annual_{user['id']}_{secrets.token_hex(4)}",
            "paymentGroup": "SUBSCRIPTION",
            "callbackUrl": f"{public_url}/api/payments/iyzico/callback?uid={user['id']}",
            "enabledInstallments": [1, 2, 3, 6],
            "buyer": {
                "id": f"PT{user['id']}",
                "name": first_name,
                "surname": last_name,
                "gsmNumber": (user.get("phone") or "+905000000000")[:20],
                "email": user["email"],
                "identityNumber": "11111111111",
                "registrationAddress": f"{user.get('city') or 'İstanbul'}, {user.get('country') or 'Türkiye'}",
                "ip": client_ip,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
            },
            "shippingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "billingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "basketItems": [
                {
                    "id": "PROMTALE_ANNUAL_PRO",
                    "name": "Promtale Yıllık Pro Paket (1 Yıl)",
                    "category1": "Dijital Üyelik",
                    "itemType": "VIRTUAL",
                    "price": price_tl,
                }
            ],
        }
        try:
            res = _iyzico_post("/payment/iyzipos/checkoutform/initialize/auth/ecom", payload)
        except Exception as exc:
            self._send_json(502, {"error": f"iyzico bağlantısı kurulamadı: {exc}"})
            return

        if res.get("status") != "success":
            self._send_json(400, {"error": res.get("errorMessage") or "iyzico ödeme formu başlatılamadı."})
            return

        self._send_json(
            200,
            {
                "paymentPageUrl": res.get("paymentPageUrl", ""),
                "checkoutFormContent": res.get("checkoutFormContent", ""),
                "token": res.get("token", ""),
            },
        )

    def _send_html_redirect(self, target_url: str):
        body = (
            f'<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">'
            f'<meta http-equiv="refresh" content="0;url={html.escape(target_url)}">'
            f'</head><body><script>window.location.replace({json.dumps(target_url)});</script></body></html>'
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_iyzico_callback(self):
        from urllib.parse import parse_qs, urlparse, quote

        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length).decode("utf-8", errors="ignore") if length > 0 else ""
        form = parse_qs(raw)
        qs = parse_qs(urlparse(self.path).query)
        token = (form.get("token", [""])[0] or qs.get("token", [""])[0] or "").strip()
        uid_str = (qs.get("uid", [""])[0] or "").strip()

        if not token or not _iyzico_configured():
            self._send_html_redirect("/index.html?payment=failed&reason=missing_token")
            return

        try:
            detail = _iyzico_post(
                "/payment/iyzipos/checkoutform/auth/ecom/detail",
                {"locale": "tr", "token": token},
            )
        except Exception:
            self._send_html_redirect("/index.html?payment=failed&reason=verify_error")
            return

        if detail.get("status") != "success" or detail.get("paymentStatus") != "SUCCESS":
            msg = quote((detail.get("errorMessage") or "Ödeme tamamlanamadı.")[:120])
            self._send_html_redirect(f"/index.html?payment=failed&reason={msg}")
            return

        user_id = None
        if uid_str.isdigit():
            user_id = int(uid_str)
        else:
            basket_id = detail.get("basketId") or ""
            m = re.match(r"promtale_annual_(\d+)_", basket_id)
            if m:
                user_id = int(m.group(1))

        if not user_id:
            self._send_html_redirect("/index.html?payment=failed&reason=user_not_found")
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                (expires_at, user_id),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO subscriptions (user_id, product_id, purchase_token, provider, status, expires_at)
                VALUES (?, 'promtale_annual_749', ?, 'iyzico', 'ACTIVE', ?)
                """,
                (user_id, token, expires_at),
            )
            conn.commit()
        self._send_html_redirect("/index.html?payment=success")

    def _handle_username_check(self):
        from urllib.parse import parse_qs, urlparse
        qs = parse_qs(urlparse(self.path).query)
        raw = (qs.get("username", [""])[0] or "").strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", raw):
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir.",
                },
            )
            return
        user = self._get_current_user()
        uid = user["id"] if user else -1
        with sqlite3.connect(DB_PATH) as conn:
            taken = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (raw, uid),
            ).fetchone()
        if taken:
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.",
                },
            )
            return
        self._send_json(
            200,
            {
                "available": True,
                "username": raw,
                "message": "Kullanıcı adı uygun (Sistem onaylı).",
            },
        )

    def _handle_profile_update(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Profil güncellemek için önce giriş yapın."})
            return

        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return

        name = (data.get("name") or user["name"]).strip()
        if len(name) < 2:
            self._send_json(400, {"error": "Ad Soyad en az 2 karakter olmalıdır."})
            return

        raw_username = (data.get("username") if data.get("username") is not None else user.get("username", ""))
        username = raw_username.strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", username):
            self._send_json(
                400,
                {"error": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir."},
            )
            return

        email = (data.get("email") if data.get("email") is not None else user["email"]).strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            self._send_json(400, {"error": "Lütfen geçerli bir e-posta adresi girin."})
            return

        phone = (data.get("phone") if data.get("phone") is not None else user.get("phone", "")).strip()[:30]
        country = (data.get("country") if data.get("country") is not None else user.get("country", "")).strip()[:60]
        city = (data.get("city") if data.get("city") is not None else user.get("city", "")).strip()[:60]
        bio = (data.get("bio") or "").strip()[:300]
        avatar_data = (data.get("avatar_data") or "")[:300_000]

        with sqlite3.connect(DB_PATH) as conn:
            taken_un = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (username, user["id"]),
            ).fetchone()
            if taken_un:
                self._send_json(409, {"error": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor."})
                return

            taken_em = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(email) = LOWER(?) AND id != ? LIMIT 1",
                (email, user["id"]),
            ).fetchone()
            if taken_em:
                self._send_json(409, {"error": "Bu e-posta adresi başka bir hesapta kayıtlı."})
                return

            conn.execute(
                """
                UPDATE users
                SET name = ?, username = ?, email = ?, phone = ?, country = ?, city = ?, bio = ?, avatar_data = ?
                WHERE id = ?
                """,
                (name, username, email, phone, country, city, bio, avatar_data, user["id"]),
            )
            conn.commit()
        self._send_json(200, {"user": self._get_current_user()})

    def _get_voter_key(self) -> str:
        user = self._get_current_user()
        if user:
            return f"user:{user['id']}"
        token = self._get_session_token()
        if token:
            return f"sess:{token}"
        client_ip = self.client_address[0] if self.client_address else "local"
        return f"ip:{client_ip}"

    def _handle_get_contests(self):
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            contests = [
                {
                    "id": r[0],
                    "title": r[1],
                    "period_type": r[2],
                    "theme": r[3],
                    "status": r[4],
                    "created_at": r[5],
                }
                for r in conn.execute(
                    "SELECT id, title, period_type, theme, status, created_at FROM contests ORDER BY id DESC"
                ).fetchall()
            ]
            voted_ids = {
                r[0]
                for r in conn.execute(
                    "SELECT entry_id FROM contest_votes WHERE voter_key = ?",
                    (voter_key,),
                ).fetchall()
            }
            entries = [
                {
                    "id": r[0],
                    "contest_id": r[1],
                    "user_id": r[2],
                    "author_name": r[3],
                    "author_avatar": r[4] or "",
                    "title": r[5],
                    "video_url": f"/uploads/contests/{r[6]}",
                    "duration_sec": r[7],
                    "votes_count": r[8],
                    "created_at": r[9],
                    "has_voted": r[0] in voted_ids,
                    "is_owner": r[10] == voter_key,
                }
                for r in conn.execute(
                    """
                    SELECT id, contest_id, user_id, author_name, author_avatar, title,
                           video_filename, duration_sec, votes_count, created_at, submitter_key
                    FROM contest_entries
                    ORDER BY votes_count DESC, id DESC
                    """
                ).fetchall()
            ]

            weekly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                JOIN contests c ON c.id = e.contest_id
                WHERE c.period_type = 'weekly'
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()
            monthly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()

            # Ayın 1., 2., 3. ve 4. haftasına göre otomatik sıralama
            weekly_buckets = {1: [], 2: [], 3: [], 4: []}
            for ent in entries:
                # created_at format: YYYY-MM-DD HH:MM:SS
                try:
                    day = int((ent["created_at"] or "2026-01-01")[8:10])
                except ValueError:
                    day = 1
                week_num = min(4, max(1, (day - 1) // 7 + 1))
                weekly_buckets[week_num].append(ent)

            weekly_rankings = [
                {
                    "week": w,
                    "label": f"{w}. Hafta",
                    "winner": weekly_buckets[w][0] if weekly_buckets[w] else None,
                    "entries": weekly_buckets[w],
                }
                for w in (1, 2, 3, 4)
            ]

            recent_sub = conn.execute(
                """
                SELECT created_at FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                ORDER BY id DESC LIMIT 1
                """,
                (voter_key,),
            ).fetchone()

        self._send_json(
            200,
            {
                "contests": contests,
                "entries": entries,
                "can_submit_this_week": recent_sub is None,
                "weekly_rankings": weekly_rankings,
                "leaders": {
                    "weekly": (
                        {
                            "author_name": weekly_leader[0],
                            "author_avatar": weekly_leader[1] or "",
                            "title": weekly_leader[2],
                            "votes": weekly_leader[3],
                            "video_url": f"/uploads/contests/{weekly_leader[4]}",
                        }
                        if weekly_leader
                        else None
                    ),
                    "monthly": (
                        {
                            "author_name": monthly_leader[0],
                            "author_avatar": monthly_leader[1] or "",
                            "title": monthly_leader[2],
                            "votes": monthly_leader[3],
                            "video_url": f"/uploads/contests/{monthly_leader[4]}",
                        }
                        if monthly_leader
                        else None
                    ),
                },
            },
        )

    def _handle_contest_submit(self):
        user = self._get_current_user()
        if not user or user.get("plan") != "annual":
            self._send_json(
                403,
                {"error": "Yarışmaya video gönderme hakkı Yıllık Pro paketine özeldir. Paketinizi yükseltip katılabilirsiniz."},
            )
            return

        submitter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            recent = conn.execute(
                """
                SELECT id FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                LIMIT 1
                """,
                (submitter_key,),
            ).fetchone()
            if recent:
                self._send_json(
                    429,
                    {"error": "Haftada yalnızca 1 video gönderme hakkınız vardır. Gelecek hafta tekrar katılabilirsiniz."},
                )
                return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 50 * 1024 * 1024:
            self._send_json(400, {"error": "Geçersiz video boyutu (maksimum 50 MB)."})
            return

        contest_id = int(self.headers.get("X-Contest-Id", "1") or "1")
        raw_title = self.headers.get("X-Video-Title", "Promtale Yarışma Videosu")
        try:
            from urllib.parse import unquote
            title = unquote(raw_title).strip()[:120] or "Promtale Yarışma Videosu"
            author_override = unquote(self.headers.get("X-Author-Name", "")).strip()[:60]
        except Exception:
            title = "Promtale Yarışma Videosu"
            author_override = ""
        duration_sec = int(self.headers.get("X-Duration-Sec", "0") or "0")

        author_name = user["name"]
        author_avatar = user["avatar_data"]
        user_id = user["id"]

        video_bytes = self.rfile.read(length)
        filename = f"entry_{secrets.token_hex(8)}.webm"
        file_path = CONTEST_UPLOADS_DIR / filename
        file_path.write_bytes(video_bytes)

        with sqlite3.connect(DB_PATH) as conn:
            contest = conn.execute("SELECT status FROM contests WHERE id = ?", (contest_id,)).fetchone()
            if not contest or contest[0] != "active":
                file_path.unlink(missing_ok=True)
                self._send_json(400, {"error": "Seçilen yarışma aktif değil."})
                return
            cur = conn.execute(
                """
                INSERT INTO contest_entries
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, video_filename, duration_sec)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, filename, duration_sec),
            )
            entry_id = cur.lastrowid
            conn.commit()

        self._send_json(201, {"entry_id": entry_id, "video_url": f"/uploads/contests/{filename}"})

    def _handle_contest_vote(self):
        data = self._read_json()
        if not data or not data.get("entry_id"):
            self._send_json(400, {"error": "entry_id gerekli."})
            return

        entry_id = int(data["entry_id"])
        voter_key = self._get_voter_key()

        with sqlite3.connect(DB_PATH) as conn:
            exists = conn.execute("SELECT id FROM contest_entries WHERE id = ?", (entry_id,)).fetchone()
            if not exists:
                self._send_json(404, {"error": "Video bulunamadı."})
                return

            already = conn.execute(
                """
                SELECT id FROM contest_votes
                WHERE entry_id = ? AND voter_key = ?
                  AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
                """,
                (entry_id, voter_key),
            ).fetchone()
            if already:
                self._send_json(
                    409,
                    {"error": "Bu ay bu videoya zaten oy verdiniz. Aynı videoya ayda sadece 1 kez oy verebilirsiniz."},
                )
                return

            conn.execute(
                "INSERT INTO contest_votes (entry_id, voter_key) VALUES (?, ?)",
                (entry_id, voter_key),
            )
            conn.execute(
                "UPDATE contest_entries SET votes_count = votes_count + 1 WHERE id = ?",
                (entry_id,),
            )
            voted = True
            conn.commit()
            new_count = conn.execute(
                "SELECT votes_count FROM contest_entries WHERE id = ?", (entry_id,)
            ).fetchone()[0]

        self._send_json(200, {"voted": voted, "votes_count": new_count})

    def _handle_contest_delete_own(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                "SELECT submitter_key, video_filename FROM contest_entries WHERE id = ?",
                (eid,),
            ).fetchone()
            if not row:
                self._send_json(404, {"error": "Yarışma videosu bulunamadı."})
                return
            if row[0] != voter_key:
                self._send_json(403, {"error": "Sadece kendi gönderdiğiniz şiiri/videoyu silebilirsiniz."})
                return
            (CONTEST_UPLOADS_DIR / row[1]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_create(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        title = (data.get("title") or "").strip()
        period_type = data.get("period_type", "weekly")
        theme = (data.get("theme") or "Serbest").strip()
        if len(title) < 3 or period_type not in ("weekly", "monthly"):
            self._send_json(400, {"error": "Geçerli bir başlık ve dönem (weekly/monthly) girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            cur = conn.execute(
                "INSERT INTO contests (title, period_type, theme, status) VALUES (?, ?, ?, 'active')",
                (title, period_type, theme),
            )
            conn.commit()
            cid = cur.lastrowid
        self._send_json(201, {"contest_id": cid})

    def _handle_admin_contest_toggle(self):
        data = self._read_json()
        cid = int((data or {}).get("contest_id") or 0)
        status = (data or {}).get("status", "closed")
        if not cid or status not in ("active", "closed"):
            self._send_json(400, {"error": "Geçersiz parametre."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("UPDATE contests SET status = ? WHERE id = ?", (status, cid))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_delete_entry(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute("SELECT video_filename FROM contest_entries WHERE id = ?", (eid,)).fetchone()
            if row:
                (CONTEST_UPLOADS_DIR / row[0]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_upgrade(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Yıllık pakete geçmek için önce giriş yapın."})
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                (expires_at, user["id"]),
            )
            conn.commit()
        updated = self._get_current_user()
        self._send_json(200, {"user": updated})

    def _handle_iyzico_checkout(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Ödeme yapmak için önce giriş yapın."})
            return
        if not _iyzico_configured():
            self._send_json(
                503,
                {"error": "iyzico API anahtarları henüz sunucuda tanımlanmadı (IYZICO_API_KEY / IYZICO_SECRET_KEY)."},
            )
            return

        settings = self._get_settings()
        price_tl = str(settings.get("annual_price_tl", "749")).strip() or "749"
        public_url = os.environ.get("PROMTALE_PUBLIC_URL", "").rstrip("/")
        if not public_url:
            host = self.headers.get("Host", "www.promtale.com")
            proto = self.headers.get("X-Forwarded-Proto", "https" if "promtale.com" in host else "http")
            public_url = f"{proto}://{host}"

        full_name = (user.get("name") or "Promtale Üyesi").strip()
        parts = full_name.split(None, 1)
        first_name = parts[0] if parts else "Promtale"
        last_name = parts[1] if len(parts) > 1 else "Üyesi"
        client_ip = (self.headers.get("X-Forwarded-For") or self.client_address[0] or "127.0.0.1").split(",")[0].strip()
        conv_id = f"pt_{user['id']}_{secrets.token_hex(6)}"

        payload = {
            "locale": "tr",
            "conversationId": conv_id,
            "price": price_tl,
            "paidPrice": price_tl,
            "currency": "TRY",
            "basketId": f"promtale_annual_{user['id']}_{secrets.token_hex(4)}",
            "paymentGroup": "SUBSCRIPTION",
            "callbackUrl": f"{public_url}/api/payments/iyzico/callback?uid={user['id']}",
            "enabledInstallments": [1, 2, 3, 6],
            "buyer": {
                "id": f"PT{user['id']}",
                "name": first_name,
                "surname": last_name,
                "gsmNumber": (user.get("phone") or "+905000000000")[:20],
                "email": user["email"],
                "identityNumber": "11111111111",
                "registrationAddress": f"{user.get('city') or 'İstanbul'}, {user.get('country') or 'Türkiye'}",
                "ip": client_ip,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
            },
            "shippingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "billingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "basketItems": [
                {
                    "id": "PROMTALE_ANNUAL_PRO",
                    "name": "Promtale Yıllık Pro Paket (1 Yıl)",
                    "category1": "Dijital Üyelik",
                    "itemType": "VIRTUAL",
                    "price": price_tl,
                }
            ],
        }
        try:
            res = _iyzico_post("/payment/iyzipos/checkoutform/initialize/auth/ecom", payload)
        except Exception as exc:
            self._send_json(502, {"error": f"iyzico bağlantısı kurulamadı: {exc}"})
            return

        if res.get("status") != "success":
            self._send_json(400, {"error": res.get("errorMessage") or "iyzico ödeme formu başlatılamadı."})
            return

        self._send_json(
            200,
            {
                "paymentPageUrl": res.get("paymentPageUrl", ""),
                "checkoutFormContent": res.get("checkoutFormContent", ""),
                "token": res.get("token", ""),
            },
        )

    def _send_html_redirect(self, target_url: str):
        body = (
            f'<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">'
            f'<meta http-equiv="refresh" content="0;url={html.escape(target_url)}">'
            f'</head><body><script>window.location.replace({json.dumps(target_url)});</script></body></html>'
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_iyzico_callback(self):
        from urllib.parse import parse_qs, urlparse, quote

        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length).decode("utf-8", errors="ignore") if length > 0 else ""
        form = parse_qs(raw)
        qs = parse_qs(urlparse(self.path).query)
        token = (form.get("token", [""])[0] or qs.get("token", [""])[0] or "").strip()
        uid_str = (qs.get("uid", [""])[0] or "").strip()

        if not token or not _iyzico_configured():
            self._send_html_redirect("/index.html?payment=failed&reason=missing_token")
            return

        try:
            detail = _iyzico_post(
                "/payment/iyzipos/checkoutform/auth/ecom/detail",
                {"locale": "tr", "token": token},
            )
        except Exception:
            self._send_html_redirect("/index.html?payment=failed&reason=verify_error")
            return

        if detail.get("status") != "success" or detail.get("paymentStatus") != "SUCCESS":
            msg = quote((detail.get("errorMessage") or "Ödeme tamamlanamadı.")[:120])
            self._send_html_redirect(f"/index.html?payment=failed&reason={msg}")
            return

        user_id = None
        if uid_str.isdigit():
            user_id = int(uid_str)
        else:
            basket_id = detail.get("basketId") or ""
            m = re.match(r"promtale_annual_(\d+)_", basket_id)
            if m:
                user_id = int(m.group(1))

        if not user_id:
            self._send_html_redirect("/index.html?payment=failed&reason=user_not_found")
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                (expires_at, user_id),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO subscriptions (user_id, product_id, purchase_token, provider, status, expires_at)
                VALUES (?, 'promtale_annual_749', ?, 'iyzico', 'ACTIVE', ?)
                """,
                (user_id, token, expires_at),
            )
            conn.commit()
        self._send_html_redirect("/index.html?payment=success")

    def _handle_username_check(self):
        from urllib.parse import parse_qs, urlparse
        qs = parse_qs(urlparse(self.path).query)
        raw = (qs.get("username", [""])[0] or "").strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", raw):
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir.",
                },
            )
            return
        user = self._get_current_user()
        uid = user["id"] if user else -1
        with sqlite3.connect(DB_PATH) as conn:
            taken = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (raw, uid),
            ).fetchone()
        if taken:
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.",
                },
            )
            return
        self._send_json(
            200,
            {
                "available": True,
                "username": raw,
                "message": "Kullanıcı adı uygun (Sistem onaylı).",
            },
        )

    def _handle_profile_update(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Profil güncellemek için önce giriş yapın."})
            return

        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return

        name = (data.get("name") or user["name"]).strip()
        if len(name) < 2:
            self._send_json(400, {"error": "Ad Soyad en az 2 karakter olmalıdır."})
            return

        raw_username = (data.get("username") if data.get("username") is not None else user.get("username", ""))
        username = raw_username.strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", username):
            self._send_json(
                400,
                {"error": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir."},
            )
            return

        email = (data.get("email") if data.get("email") is not None else user["email"]).strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            self._send_json(400, {"error": "Lütfen geçerli bir e-posta adresi girin."})
            return

        phone = (data.get("phone") if data.get("phone") is not None else user.get("phone", "")).strip()[:30]
        country = (data.get("country") if data.get("country") is not None else user.get("country", "")).strip()[:60]
        city = (data.get("city") if data.get("city") is not None else user.get("city", "")).strip()[:60]
        bio = (data.get("bio") or "").strip()[:300]
        avatar_data = (data.get("avatar_data") or "")[:300_000]

        with sqlite3.connect(DB_PATH) as conn:
            taken_un = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (username, user["id"]),
            ).fetchone()
            if taken_un:
                self._send_json(409, {"error": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor."})
                return

            taken_em = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(email) = LOWER(?) AND id != ? LIMIT 1",
                (email, user["id"]),
            ).fetchone()
            if taken_em:
                self._send_json(409, {"error": "Bu e-posta adresi başka bir hesapta kayıtlı."})
                return

            conn.execute(
                """
                UPDATE users
                SET name = ?, username = ?, email = ?, phone = ?, country = ?, city = ?, bio = ?, avatar_data = ?
                WHERE id = ?
                """,
                (name, username, email, phone, country, city, bio, avatar_data, user["id"]),
            )
            conn.commit()
        self._send_json(200, {"user": self._get_current_user()})

    def _get_voter_key(self) -> str:
        user = self._get_current_user()
        if user:
            return f"user:{user['id']}"
        token = self._get_session_token()
        if token:
            return f"sess:{token}"
        client_ip = self.client_address[0] if self.client_address else "local"
        return f"ip:{client_ip}"

    def _handle_get_contests(self):
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            contests = [
                {
                    "id": r[0],
                    "title": r[1],
                    "period_type": r[2],
                    "theme": r[3],
                    "status": r[4],
                    "created_at": r[5],
                }
                for r in conn.execute(
                    "SELECT id, title, period_type, theme, status, created_at FROM contests ORDER BY id DESC"
                ).fetchall()
            ]
            voted_ids = {
                r[0]
                for r in conn.execute(
                    "SELECT entry_id FROM contest_votes WHERE voter_key = ?",
                    (voter_key,),
                ).fetchall()
            }
            entries = [
                {
                    "id": r[0],
                    "contest_id": r[1],
                    "user_id": r[2],
                    "author_name": r[3],
                    "author_avatar": r[4] or "",
                    "title": r[5],
                    "video_url": f"/uploads/contests/{r[6]}",
                    "duration_sec": r[7],
                    "votes_count": r[8],
                    "created_at": r[9],
                    "has_voted": r[0] in voted_ids,
                    "is_owner": r[10] == voter_key,
                }
                for r in conn.execute(
                    """
                    SELECT id, contest_id, user_id, author_name, author_avatar, title,
                           video_filename, duration_sec, votes_count, created_at, submitter_key
                    FROM contest_entries
                    ORDER BY votes_count DESC, id DESC
                    """
                ).fetchall()
            ]

            weekly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                JOIN contests c ON c.id = e.contest_id
                WHERE c.period_type = 'weekly'
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()
            monthly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()

            # Ayın 1., 2., 3. ve 4. haftasına göre otomatik sıralama
            weekly_buckets = {1: [], 2: [], 3: [], 4: []}
            for ent in entries:
                # created_at format: YYYY-MM-DD HH:MM:SS
                try:
                    day = int((ent["created_at"] or "2026-01-01")[8:10])
                except ValueError:
                    day = 1
                week_num = min(4, max(1, (day - 1) // 7 + 1))
                weekly_buckets[week_num].append(ent)

            weekly_rankings = [
                {
                    "week": w,
                    "label": f"{w}. Hafta",
                    "winner": weekly_buckets[w][0] if weekly_buckets[w] else None,
                    "entries": weekly_buckets[w],
                }
                for w in (1, 2, 3, 4)
            ]

            recent_sub = conn.execute(
                """
                SELECT created_at FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                ORDER BY id DESC LIMIT 1
                """,
                (voter_key,),
            ).fetchone()

        self._send_json(
            200,
            {
                "contests": contests,
                "entries": entries,
                "can_submit_this_week": recent_sub is None,
                "weekly_rankings": weekly_rankings,
                "leaders": {
                    "weekly": (
                        {
                            "author_name": weekly_leader[0],
                            "author_avatar": weekly_leader[1] or "",
                            "title": weekly_leader[2],
                            "votes": weekly_leader[3],
                            "video_url": f"/uploads/contests/{weekly_leader[4]}",
                        }
                        if weekly_leader
                        else None
                    ),
                    "monthly": (
                        {
                            "author_name": monthly_leader[0],
                            "author_avatar": monthly_leader[1] or "",
                            "title": monthly_leader[2],
                            "votes": monthly_leader[3],
                            "video_url": f"/uploads/contests/{monthly_leader[4]}",
                        }
                        if monthly_leader
                        else None
                    ),
                },
            },
        )

    def _handle_contest_submit(self):
        user = self._get_current_user()
        if not user or user.get("plan") != "annual":
            self._send_json(
                403,
                {"error": "Yarışmaya video gönderme hakkı Yıllık Pro paketine özeldir. Paketinizi yükseltip katılabilirsiniz."},
            )
            return

        submitter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            recent = conn.execute(
                """
                SELECT id FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                LIMIT 1
                """,
                (submitter_key,),
            ).fetchone()
            if recent:
                self._send_json(
                    429,
                    {"error": "Haftada yalnızca 1 video gönderme hakkınız vardır. Gelecek hafta tekrar katılabilirsiniz."},
                )
                return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 50 * 1024 * 1024:
            self._send_json(400, {"error": "Geçersiz video boyutu (maksimum 50 MB)."})
            return

        contest_id = int(self.headers.get("X-Contest-Id", "1") or "1")
        raw_title = self.headers.get("X-Video-Title", "Promtale Yarışma Videosu")
        try:
            from urllib.parse import unquote
            title = unquote(raw_title).strip()[:120] or "Promtale Yarışma Videosu"
            author_override = unquote(self.headers.get("X-Author-Name", "")).strip()[:60]
        except Exception:
            title = "Promtale Yarışma Videosu"
            author_override = ""
        duration_sec = int(self.headers.get("X-Duration-Sec", "0") or "0")

        author_name = user["name"]
        author_avatar = user["avatar_data"]
        user_id = user["id"]

        video_bytes = self.rfile.read(length)
        filename = f"entry_{secrets.token_hex(8)}.webm"
        file_path = CONTEST_UPLOADS_DIR / filename
        file_path.write_bytes(video_bytes)

        with sqlite3.connect(DB_PATH) as conn:
            contest = conn.execute("SELECT status FROM contests WHERE id = ?", (contest_id,)).fetchone()
            if not contest or contest[0] != "active":
                file_path.unlink(missing_ok=True)
                self._send_json(400, {"error": "Seçilen yarışma aktif değil."})
                return
            cur = conn.execute(
                """
                INSERT INTO contest_entries
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, video_filename, duration_sec)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, filename, duration_sec),
            )
            entry_id = cur.lastrowid
            conn.commit()

        self._send_json(201, {"entry_id": entry_id, "video_url": f"/uploads/contests/{filename}"})

    def _handle_contest_vote(self):
        data = self._read_json()
        if not data or not data.get("entry_id"):
            self._send_json(400, {"error": "entry_id gerekli."})
            return

        entry_id = int(data["entry_id"])
        voter_key = self._get_voter_key()

        with sqlite3.connect(DB_PATH) as conn:
            exists = conn.execute("SELECT id FROM contest_entries WHERE id = ?", (entry_id,)).fetchone()
            if not exists:
                self._send_json(404, {"error": "Video bulunamadı."})
                return

            already = conn.execute(
                """
                SELECT id FROM contest_votes
                WHERE entry_id = ? AND voter_key = ?
                  AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
                """,
                (entry_id, voter_key),
            ).fetchone()
            if already:
                self._send_json(
                    409,
                    {"error": "Bu ay bu videoya zaten oy verdiniz. Aynı videoya ayda sadece 1 kez oy verebilirsiniz."},
                )
                return

            conn.execute(
                "INSERT INTO contest_votes (entry_id, voter_key) VALUES (?, ?)",
                (entry_id, voter_key),
            )
            conn.execute(
                "UPDATE contest_entries SET votes_count = votes_count + 1 WHERE id = ?",
                (entry_id,),
            )
            voted = True
            conn.commit()
            new_count = conn.execute(
                "SELECT votes_count FROM contest_entries WHERE id = ?", (entry_id,)
            ).fetchone()[0]

        self._send_json(200, {"voted": voted, "votes_count": new_count})

    def _handle_contest_delete_own(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                "SELECT submitter_key, video_filename FROM contest_entries WHERE id = ?",
                (eid,),
            ).fetchone()
            if not row:
                self._send_json(404, {"error": "Yarışma videosu bulunamadı."})
                return
            if row[0] != voter_key:
                self._send_json(403, {"error": "Sadece kendi gönderdiğiniz şiiri/videoyu silebilirsiniz."})
                return
            (CONTEST_UPLOADS_DIR / row[1]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_create(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        title = (data.get("title") or "").strip()
        period_type = data.get("period_type", "weekly")
        theme = (data.get("theme") or "Serbest").strip()
        if len(title) < 3 or period_type not in ("weekly", "monthly"):
            self._send_json(400, {"error": "Geçerli bir başlık ve dönem (weekly/monthly) girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            cur = conn.execute(
                "INSERT INTO contests (title, period_type, theme, status) VALUES (?, ?, ?, 'active')",
                (title, period_type, theme),
            )
            conn.commit()
            cid = cur.lastrowid
        self._send_json(201, {"contest_id": cid})

    def _handle_admin_contest_toggle(self):
        data = self._read_json()
        cid = int((data or {}).get("contest_id") or 0)
        status = (data or {}).get("status", "closed")
        if not cid or status not in ("active", "closed"):
            self._send_json(400, {"error": "Geçersiz parametre."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("UPDATE contests SET status = ? WHERE id = ?", (status, cid))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_delete_entry(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute("SELECT video_filename FROM contest_entries WHERE id = ?", (eid,)).fetchone()
            if row:
                (CONTEST_UPLOADS_DIR / row[0]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _verify_with_google_play_api(self, purchase_token: str) -> tuple[bool, str | None, str]:
        """Google Play Developer API subscriptionsv2 doğrulaması."""
        access_token = os.environ.get("GOOGLE_PLAY_ACCESS_TOKEN", "").strip()
        if not access_token:
            return False, None, "GOOGLE_PLAY_ACCESS_TOKEN tanımlı değil."

        url = (
            f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/"
            f"{GOOGLE_PLAY_PACKAGE_NAME}/purchases/subscriptionsv2/tokens/{purchase_token}"
        )
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {access_token}"})
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return False, None, f"Google Play API hatası: HTTP {exc.code}"
        except Exception as exc:
            return False, None, f"Google Play bağlantı hatası: {exc}"

        sub_state = data.get("subscriptionState", "")
        if sub_state != "SUBSCRIPTION_STATE_ACTIVE":
            return False, None, f"Abonelik aktif değil ({sub_state})."

        line_items = data.get("lineItems") or []
        expiry_raw = line_items[0].get("expiryTime") if line_items else None
        expires_at = expiry_raw[:10] if expiry_raw else None
        return True, expires_at, "ok"

    def _handle_google_play_verify(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Satın alma doğrulaması için önce giriş yapın."})
            return

        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek gövdesi."})
            return

        product_id = (data.get("product_id") or "").strip()
        purchase_token = (data.get("purchase_token") or "").strip()
        is_sandbox = bool(data.get("sandbox", False))

        if product_id != GOOGLE_PLAY_PRODUCT_ID:
            self._send_json(400, {"error": "Geçersiz ürün kimliği."})
            return
        if not purchase_token:
            self._send_json(400, {"error": "purchase_token eksik."})
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")

        if BILLING_MODE == "production" or (not is_sandbox and os.environ.get("GOOGLE_PLAY_ACCESS_TOKEN")):
            ok, api_expiry, msg = self._verify_with_google_play_api(purchase_token)
            if not ok:
                self._send_json(403, {"error": msg})
                return
            if api_expiry:
                expires_at = api_expiry
        elif BILLING_MODE == "production" and is_sandbox:
            self._send_json(403, {"error": "Üretim modunda sandbox satın alma kabul edilmez."})
            return

        try:
            with sqlite3.connect(DB_PATH) as conn:
                conn.execute(
                    """
                    INSERT INTO subscriptions (user_id, product_id, purchase_token, provider, status, expires_at)
                    VALUES (?, ?, ?, 'google_play', 'active', ?)
                    """,
                    (user["id"], product_id, purchase_token, expires_at),
                )
                conn.execute(
                    "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                    (expires_at, user["id"]),
                )
                conn.commit()
        except sqlite3.IntegrityError:
            self._send_json(409, {"error": "Bu satın alma fişi (purchase_token) zaten kullanılmış."})
            return

        updated = self._get_current_user()
        self._send_json(200, {"user": updated})

    def _handle_iyzico_checkout(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Ödeme yapmak için önce giriş yapın."})
            return
        if not _iyzico_configured():
            self._send_json(
                503,
                {"error": "iyzico API anahtarları henüz sunucuda tanımlanmadı (IYZICO_API_KEY / IYZICO_SECRET_KEY)."},
            )
            return

        settings = self._get_settings()
        price_tl = str(settings.get("annual_price_tl", "749")).strip() or "749"
        public_url = os.environ.get("PROMTALE_PUBLIC_URL", "").rstrip("/")
        if not public_url:
            host = self.headers.get("Host", "www.promtale.com")
            proto = self.headers.get("X-Forwarded-Proto", "https" if "promtale.com" in host else "http")
            public_url = f"{proto}://{host}"

        full_name = (user.get("name") or "Promtale Üyesi").strip()
        parts = full_name.split(None, 1)
        first_name = parts[0] if parts else "Promtale"
        last_name = parts[1] if len(parts) > 1 else "Üyesi"
        client_ip = (self.headers.get("X-Forwarded-For") or self.client_address[0] or "127.0.0.1").split(",")[0].strip()
        conv_id = f"pt_{user['id']}_{secrets.token_hex(6)}"

        payload = {
            "locale": "tr",
            "conversationId": conv_id,
            "price": price_tl,
            "paidPrice": price_tl,
            "currency": "TRY",
            "basketId": f"promtale_annual_{user['id']}_{secrets.token_hex(4)}",
            "paymentGroup": "SUBSCRIPTION",
            "callbackUrl": f"{public_url}/api/payments/iyzico/callback?uid={user['id']}",
            "enabledInstallments": [1, 2, 3, 6],
            "buyer": {
                "id": f"PT{user['id']}",
                "name": first_name,
                "surname": last_name,
                "gsmNumber": (user.get("phone") or "+905000000000")[:20],
                "email": user["email"],
                "identityNumber": "11111111111",
                "registrationAddress": f"{user.get('city') or 'İstanbul'}, {user.get('country') or 'Türkiye'}",
                "ip": client_ip,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
            },
            "shippingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "billingAddress": {
                "contactName": full_name,
                "city": user.get("city") or "İstanbul",
                "country": user.get("country") or "Türkiye",
                "address": "Dijital Abonelik (Anında Teslimat)",
            },
            "basketItems": [
                {
                    "id": "PROMTALE_ANNUAL_PRO",
                    "name": "Promtale Yıllık Pro Paket (1 Yıl)",
                    "category1": "Dijital Üyelik",
                    "itemType": "VIRTUAL",
                    "price": price_tl,
                }
            ],
        }
        try:
            res = _iyzico_post("/payment/iyzipos/checkoutform/initialize/auth/ecom", payload)
        except Exception as exc:
            self._send_json(502, {"error": f"iyzico bağlantısı kurulamadı: {exc}"})
            return

        if res.get("status") != "success":
            self._send_json(400, {"error": res.get("errorMessage") or "iyzico ödeme formu başlatılamadı."})
            return

        self._send_json(
            200,
            {
                "paymentPageUrl": res.get("paymentPageUrl", ""),
                "checkoutFormContent": res.get("checkoutFormContent", ""),
                "token": res.get("token", ""),
            },
        )

    def _send_html_redirect(self, target_url: str):
        body = (
            f'<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8">'
            f'<meta http-equiv="refresh" content="0;url={html.escape(target_url)}">'
            f'</head><body><script>window.location.replace({json.dumps(target_url)});</script></body></html>'
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_iyzico_callback(self):
        from urllib.parse import parse_qs, urlparse, quote

        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length).decode("utf-8", errors="ignore") if length > 0 else ""
        form = parse_qs(raw)
        qs = parse_qs(urlparse(self.path).query)
        token = (form.get("token", [""])[0] or qs.get("token", [""])[0] or "").strip()
        uid_str = (qs.get("uid", [""])[0] or "").strip()

        if not token or not _iyzico_configured():
            self._send_html_redirect("/index.html?payment=failed&reason=missing_token")
            return

        try:
            detail = _iyzico_post(
                "/payment/iyzipos/checkoutform/auth/ecom/detail",
                {"locale": "tr", "token": token},
            )
        except Exception:
            self._send_html_redirect("/index.html?payment=failed&reason=verify_error")
            return

        if detail.get("status") != "success" or detail.get("paymentStatus") != "SUCCESS":
            msg = quote((detail.get("errorMessage") or "Ödeme tamamlanamadı.")[:120])
            self._send_html_redirect(f"/index.html?payment=failed&reason={msg}")
            return

        user_id = None
        if uid_str.isdigit():
            user_id = int(uid_str)
        else:
            basket_id = detail.get("basketId") or ""
            m = re.match(r"promtale_annual_(\d+)_", basket_id)
            if m:
                user_id = int(m.group(1))

        if not user_id:
            self._send_html_redirect("/index.html?payment=failed&reason=user_not_found")
            return

        expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET plan = 'annual', plan_expires_at = ? WHERE id = ?",
                (expires_at, user_id),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO subscriptions (user_id, product_id, purchase_token, provider, status, expires_at)
                VALUES (?, 'promtale_annual_749', ?, 'iyzico', 'ACTIVE', ?)
                """,
                (user_id, token, expires_at),
            )
            conn.commit()
        self._send_html_redirect("/index.html?payment=success")

    def _handle_username_check(self):
        from urllib.parse import parse_qs, urlparse
        qs = parse_qs(urlparse(self.path).query)
        raw = (qs.get("username", [""])[0] or "").strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", raw):
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir.",
                },
            )
            return
        user = self._get_current_user()
        uid = user["id"] if user else -1
        with sqlite3.connect(DB_PATH) as conn:
            taken = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (raw, uid),
            ).fetchone()
        if taken:
            self._send_json(
                200,
                {
                    "available": False,
                    "username": raw,
                    "message": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.",
                },
            )
            return
        self._send_json(
            200,
            {
                "available": True,
                "username": raw,
                "message": "Kullanıcı adı uygun (Sistem onaylı).",
            },
        )

    def _handle_profile_update(self):
        user = self._get_current_user()
        if not user:
            self._send_json(401, {"error": "Profil güncellemek için önce giriş yapın."})
            return

        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return

        name = (data.get("name") or user["name"]).strip()
        if len(name) < 2:
            self._send_json(400, {"error": "Ad Soyad en az 2 karakter olmalıdır."})
            return

        raw_username = (data.get("username") if data.get("username") is not None else user.get("username", ""))
        username = raw_username.strip().lower().lstrip("@")
        if not re.fullmatch(r"[a-z0-9_]{3,24}", username):
            self._send_json(
                400,
                {"error": "Kullanıcı adı 3-24 karakter olmalı; yalnızca küçük harf, rakam ve _ içermelidir."},
            )
            return

        email = (data.get("email") if data.get("email") is not None else user["email"]).strip().lower()
        if "@" not in email or "." not in email.split("@")[-1]:
            self._send_json(400, {"error": "Lütfen geçerli bir e-posta adresi girin."})
            return

        phone = (data.get("phone") if data.get("phone") is not None else user.get("phone", "")).strip()[:30]
        country = (data.get("country") if data.get("country") is not None else user.get("country", "")).strip()[:60]
        city = (data.get("city") if data.get("city") is not None else user.get("city", "")).strip()[:60]
        bio = (data.get("bio") or "").strip()[:300]
        avatar_data = (data.get("avatar_data") or "")[:300_000]

        with sqlite3.connect(DB_PATH) as conn:
            taken_un = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1",
                (username, user["id"]),
            ).fetchone()
            if taken_un:
                self._send_json(409, {"error": "Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor."})
                return

            taken_em = conn.execute(
                "SELECT 1 FROM users WHERE LOWER(email) = LOWER(?) AND id != ? LIMIT 1",
                (email, user["id"]),
            ).fetchone()
            if taken_em:
                self._send_json(409, {"error": "Bu e-posta adresi başka bir hesapta kayıtlı."})
                return

            conn.execute(
                """
                UPDATE users
                SET name = ?, username = ?, email = ?, phone = ?, country = ?, city = ?, bio = ?, avatar_data = ?
                WHERE id = ?
                """,
                (name, username, email, phone, country, city, bio, avatar_data, user["id"]),
            )
            conn.commit()
        self._send_json(200, {"user": self._get_current_user()})

    def _get_voter_key(self) -> str:
        user = self._get_current_user()
        if user:
            return f"user:{user['id']}"
        token = self._get_session_token()
        if token:
            return f"sess:{token}"
        client_ip = self.client_address[0] if self.client_address else "local"
        return f"ip:{client_ip}"

    def _handle_get_contests(self):
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            contests = [
                {
                    "id": r[0],
                    "title": r[1],
                    "period_type": r[2],
                    "theme": r[3],
                    "status": r[4],
                    "created_at": r[5],
                }
                for r in conn.execute(
                    "SELECT id, title, period_type, theme, status, created_at FROM contests ORDER BY id DESC"
                ).fetchall()
            ]
            voted_ids = {
                r[0]
                for r in conn.execute(
                    "SELECT entry_id FROM contest_votes WHERE voter_key = ?",
                    (voter_key,),
                ).fetchall()
            }
            entries = [
                {
                    "id": r[0],
                    "contest_id": r[1],
                    "user_id": r[2],
                    "author_name": r[3],
                    "author_avatar": r[4] or "",
                    "title": r[5],
                    "video_url": f"/uploads/contests/{r[6]}",
                    "duration_sec": r[7],
                    "votes_count": r[8],
                    "created_at": r[9],
                    "has_voted": r[0] in voted_ids,
                    "is_owner": r[10] == voter_key,
                }
                for r in conn.execute(
                    """
                    SELECT id, contest_id, user_id, author_name, author_avatar, title,
                           video_filename, duration_sec, votes_count, created_at, submitter_key
                    FROM contest_entries
                    ORDER BY votes_count DESC, id DESC
                    """
                ).fetchall()
            ]

            weekly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                JOIN contests c ON c.id = e.contest_id
                WHERE c.period_type = 'weekly'
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()
            monthly_leader = conn.execute(
                """
                SELECT e.author_name, e.author_avatar, e.title, e.votes_count, e.video_filename
                FROM contest_entries e
                ORDER BY e.votes_count DESC, e.id DESC
                LIMIT 1
                """
            ).fetchone()

            # Ayın 1., 2., 3. ve 4. haftasına göre otomatik sıralama
            weekly_buckets = {1: [], 2: [], 3: [], 4: []}
            for ent in entries:
                # created_at format: YYYY-MM-DD HH:MM:SS
                try:
                    day = int((ent["created_at"] or "2026-01-01")[8:10])
                except ValueError:
                    day = 1
                week_num = min(4, max(1, (day - 1) // 7 + 1))
                weekly_buckets[week_num].append(ent)

            weekly_rankings = [
                {
                    "week": w,
                    "label": f"{w}. Hafta",
                    "winner": weekly_buckets[w][0] if weekly_buckets[w] else None,
                    "entries": weekly_buckets[w],
                }
                for w in (1, 2, 3, 4)
            ]

            recent_sub = conn.execute(
                """
                SELECT created_at FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                ORDER BY id DESC LIMIT 1
                """,
                (voter_key,),
            ).fetchone()

        self._send_json(
            200,
            {
                "contests": contests,
                "entries": entries,
                "can_submit_this_week": recent_sub is None,
                "weekly_rankings": weekly_rankings,
                "leaders": {
                    "weekly": (
                        {
                            "author_name": weekly_leader[0],
                            "author_avatar": weekly_leader[1] or "",
                            "title": weekly_leader[2],
                            "votes": weekly_leader[3],
                            "video_url": f"/uploads/contests/{weekly_leader[4]}",
                        }
                        if weekly_leader
                        else None
                    ),
                    "monthly": (
                        {
                            "author_name": monthly_leader[0],
                            "author_avatar": monthly_leader[1] or "",
                            "title": monthly_leader[2],
                            "votes": monthly_leader[3],
                            "video_url": f"/uploads/contests/{monthly_leader[4]}",
                        }
                        if monthly_leader
                        else None
                    ),
                },
            },
        )

    def _handle_contest_submit(self):
        user = self._get_current_user()
        if not user or user.get("plan") != "annual":
            self._send_json(
                403,
                {"error": "Yarışmaya video gönderme hakkı Yıllık Pro paketine özeldir. Paketinizi yükseltip katılabilirsiniz."},
            )
            return

        submitter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            recent = conn.execute(
                """
                SELECT id FROM contest_entries
                WHERE submitter_key = ? AND created_at >= datetime('now', '-7 days')
                LIMIT 1
                """,
                (submitter_key,),
            ).fetchone()
            if recent:
                self._send_json(
                    429,
                    {"error": "Haftada yalnızca 1 video gönderme hakkınız vardır. Gelecek hafta tekrar katılabilirsiniz."},
                )
                return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 50 * 1024 * 1024:
            self._send_json(400, {"error": "Geçersiz video boyutu (maksimum 50 MB)."})
            return

        contest_id = int(self.headers.get("X-Contest-Id", "1") or "1")
        raw_title = self.headers.get("X-Video-Title", "Promtale Yarışma Videosu")
        try:
            from urllib.parse import unquote
            title = unquote(raw_title).strip()[:120] or "Promtale Yarışma Videosu"
            author_override = unquote(self.headers.get("X-Author-Name", "")).strip()[:60]
        except Exception:
            title = "Promtale Yarışma Videosu"
            author_override = ""
        duration_sec = int(self.headers.get("X-Duration-Sec", "0") or "0")

        author_name = user["name"]
        author_avatar = user["avatar_data"]
        user_id = user["id"]

        video_bytes = self.rfile.read(length)
        filename = f"entry_{secrets.token_hex(8)}.webm"
        file_path = CONTEST_UPLOADS_DIR / filename
        file_path.write_bytes(video_bytes)

        with sqlite3.connect(DB_PATH) as conn:
            contest = conn.execute("SELECT status FROM contests WHERE id = ?", (contest_id,)).fetchone()
            if not contest or contest[0] != "active":
                file_path.unlink(missing_ok=True)
                self._send_json(400, {"error": "Seçilen yarışma aktif değil."})
                return
            cur = conn.execute(
                """
                INSERT INTO contest_entries
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, video_filename, duration_sec)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (contest_id, user_id, submitter_key, author_name, author_avatar, title, filename, duration_sec),
            )
            entry_id = cur.lastrowid
            conn.commit()

        self._send_json(201, {"entry_id": entry_id, "video_url": f"/uploads/contests/{filename}"})

    def _handle_contest_vote(self):
        data = self._read_json()
        if not data or not data.get("entry_id"):
            self._send_json(400, {"error": "entry_id gerekli."})
            return

        entry_id = int(data["entry_id"])
        voter_key = self._get_voter_key()

        with sqlite3.connect(DB_PATH) as conn:
            exists = conn.execute("SELECT id FROM contest_entries WHERE id = ?", (entry_id,)).fetchone()
            if not exists:
                self._send_json(404, {"error": "Video bulunamadı."})
                return

            already = conn.execute(
                """
                SELECT id FROM contest_votes
                WHERE entry_id = ? AND voter_key = ?
                  AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
                """,
                (entry_id, voter_key),
            ).fetchone()
            if already:
                self._send_json(
                    409,
                    {"error": "Bu ay bu videoya zaten oy verdiniz. Aynı videoya ayda sadece 1 kez oy verebilirsiniz."},
                )
                return

            conn.execute(
                "INSERT INTO contest_votes (entry_id, voter_key) VALUES (?, ?)",
                (entry_id, voter_key),
            )
            conn.execute(
                "UPDATE contest_entries SET votes_count = votes_count + 1 WHERE id = ?",
                (entry_id,),
            )
            voted = True
            conn.commit()
            new_count = conn.execute(
                "SELECT votes_count FROM contest_entries WHERE id = ?", (entry_id,)
            ).fetchone()[0]

        self._send_json(200, {"voted": voted, "votes_count": new_count})

    def _handle_contest_delete_own(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        voter_key = self._get_voter_key()
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute(
                "SELECT submitter_key, video_filename FROM contest_entries WHERE id = ?",
                (eid,),
            ).fetchone()
            if not row:
                self._send_json(404, {"error": "Yarışma videosu bulunamadı."})
                return
            if row[0] != voter_key:
                self._send_json(403, {"error": "Sadece kendi gönderdiğiniz şiiri/videoyu silebilirsiniz."})
                return
            (CONTEST_UPLOADS_DIR / row[1]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_create(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        title = (data.get("title") or "").strip()
        period_type = data.get("period_type", "weekly")
        theme = (data.get("theme") or "Serbest").strip()
        if len(title) < 3 or period_type not in ("weekly", "monthly"):
            self._send_json(400, {"error": "Geçerli bir başlık ve dönem (weekly/monthly) girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            cur = conn.execute(
                "INSERT INTO contests (title, period_type, theme, status) VALUES (?, ?, ?, 'active')",
                (title, period_type, theme),
            )
            conn.commit()
            cid = cur.lastrowid
        self._send_json(201, {"contest_id": cid})

    def _handle_admin_contest_toggle(self):
        data = self._read_json()
        cid = int((data or {}).get("contest_id") or 0)
        status = (data or {}).get("status", "closed")
        if not cid or status not in ("active", "closed"):
            self._send_json(400, {"error": "Geçersiz parametre."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("UPDATE contests SET status = ? WHERE id = ?", (status, cid))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_contest_delete_entry(self):
        data = self._read_json()
        eid = int((data or {}).get("entry_id") or 0)
        if not eid:
            self._send_json(400, {"error": "entry_id gerekli."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            row = conn.execute("SELECT video_filename FROM contest_entries WHERE id = ?", (eid,)).fetchone()
            if row:
                (CONTEST_UPLOADS_DIR / row[0]).unlink(missing_ok=True)
            conn.execute("DELETE FROM contest_entries WHERE id = ?", (eid,))
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_overview(self):
        settings = self._get_settings()
        annual_price = int(settings.get("annual_price_tl", "749"))
        with sqlite3.connect(DB_PATH) as conn:
            users = [
                {
                    "id": r[0],
                    "name": r[1],
                    "email": r[2],
                    "plan": r[3],
                    "free_credits": r[4],
                    "plan_expires_at": r[5],
                    "is_admin": bool(r[6]),
                    "created_at": r[7],
                }
                for r in conn.execute(
                    "SELECT id, name, email, plan, free_credits, plan_expires_at, is_admin, created_at FROM users ORDER BY id DESC"
                ).fetchall()
            ]
            subs = [
                {
                    "id": r[0],
                    "user_id": r[1],
                    "email": r[2],
                    "product_id": r[3],
                    "purchase_token": r[4],
                    "provider": r[5],
                    "status": r[6],
                    "expires_at": r[7],
                    "verified_at": r[8],
                }
                for r in conn.execute(
                    """
                    SELECT s.id, s.user_id, u.email, s.product_id, s.purchase_token, s.provider, s.status, s.expires_at, s.verified_at
                    FROM subscriptions s
                    LEFT JOIN users u ON u.id = s.user_id
                    ORDER BY s.id DESC
                    """
                ).fetchall()
            ]

        annual_count = sum(1 for u in users if u["plan"] == "annual" and not u["is_admin"])
        free_count = sum(1 for u in users if u["plan"] == "free")
        stats = {
            "total_users": len(users),
            "free_users": free_count,
            "annual_users": annual_count,
            "estimated_revenue_tl": annual_count * annual_price,
            "total_subscriptions": len(subs),
        }
        self._send_json(200, {"stats": stats, "users": users, "subscriptions": subs, "settings": settings})

    def _handle_admin_user_update(self):
        data = self._read_json()
        if not data or not data.get("user_id"):
            self._send_json(400, {"error": "user_id gerekli."})
            return

        uid = int(data["user_id"])
        plan = data.get("plan", "free")
        if plan not in ("free", "annual"):
            self._send_json(400, {"error": "Geçersiz plan."})
            return
        credits = max(0, int(data.get("free_credits", 0)))
        expires_at = data.get("plan_expires_at") or None
        if plan == "annual" and not expires_at:
            expires_at = (datetime.now(timezone.utc) + timedelta(days=365)).strftime("%Y-%m-%d")

        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "UPDATE users SET plan = ?, free_credits = ?, plan_expires_at = ? WHERE id = ?",
                (plan, credits, expires_at, uid),
            )
            conn.commit()
        self._send_json(200, {"ok": True})

    def _handle_contact_submit(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return
        name = (data.get("name") or "").strip()
        email = (data.get("email") or "").strip()
        message = (data.get("message") or "").strip()
        if len(name) < 2 or "@" not in email or len(message) < 5:
            self._send_json(400, {"error": "Lütfen ad, geçerli e-posta ve mesajınızı girin."})
            return
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                "INSERT INTO contact_messages (name, email, message) VALUES (?, ?, ?)",
                (name[:80], email[:120], message[:1000]),
            )
            conn.commit()
        self._send_json(201, {"ok": True})

    def _handle_admin_settings(self):
        data = self._read_json()
        if not data:
            self._send_json(400, {"error": "Geçersiz istek."})
            return

        allowed = {
            "annual_price_tl",
            "free_credits_default",
            "guest_credits_default",
            "google_play_product_id",
            "google_play_package",
        }
        with sqlite3.connect(DB_PATH) as conn:
            for k, v in data.items():
                if k in allowed:
                    conn.execute(
                        "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                        (k, str(v).strip()),
                    )
            conn.commit()
        self._send_json(200, {"settings": self._get_settings()})


def _get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class QuietThreadingHTTPServer(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        _, exc, _ = sys.exc_info()
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


def main():
    init_db()
    host = os.environ.get("HOST", "0.0.0.0")
    server = QuietThreadingHTTPServer((host, PORT), StudioHandler)
    lan_ip = _get_lan_ip()
    print(f"Promtale çalışıyor: http://127.0.0.1:{PORT} (Ağ: http://{lan_ip}:{PORT})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu durduruldu.")
        server.server_close()
        sys.exit(0)


if __name__ == "__main__":
    main()
