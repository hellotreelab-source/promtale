(() => {
  const el = {
    authScreen: document.getElementById("adminAuthScreen"),
    adminShell: document.getElementById("adminShell"),
    authMsg: document.getElementById("adminAuthMsg"),
    loginForm: document.getElementById("adminLoginForm"),
    adminEmail: document.getElementById("adminEmail"),
    adminPassword: document.getElementById("adminPassword"),
    refreshBtn: document.getElementById("adminRefreshBtn"),
    logoutBtn: document.getElementById("adminLogoutBtn"),
    statTotalUsers: document.getElementById("statTotalUsers"),
    statFreeUsers: document.getElementById("statFreeUsers"),
    statAnnualUsers: document.getElementById("statAnnualUsers"),
    statRevenue: document.getElementById("statRevenue"),
    settingsForm: document.getElementById("settingsForm"),
    setAnnualPrice: document.getElementById("setAnnualPrice"),
    setFreeCredits: document.getElementById("setFreeCredits"),
    setGuestCredits: document.getElementById("setGuestCredits"),
    setProductId: document.getElementById("setProductId"),
    setPackageName: document.getElementById("setPackageName"),
    settingsSavedMsg: document.getElementById("settingsSavedMsg"),
    userSearchInput: document.getElementById("userSearchInput"),
    usersTableBody: document.getElementById("usersTableBody"),
    subsTableBody: document.getElementById("subsTableBody"),
    subsCountTag: document.getElementById("subsCountTag"),
    createContestForm: document.getElementById("createContestForm"),
    newContestTitle: document.getElementById("newContestTitle"),
    newContestPeriod: document.getElementById("newContestPeriod"),
    newContestTheme: document.getElementById("newContestTheme"),
    adminContestsList: document.getElementById("adminContestsList"),
    adminContestEntriesBody: document.getElementById("adminContestEntriesBody"),
    contestAdminCountTag: document.getElementById("contestAdminCountTag")
  };

  let allUsers = [];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showAuthError(msg) {
    el.authMsg.textContent = msg;
    el.authMsg.className = "auth-message error";
    el.authMsg.classList.remove("hidden");
  }

  async function api(url, method = "GET", body = null) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : null
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "İşlem başarısız.");
    return data;
  }

  function renderUsers() {
    const q = (el.userSearchInput.value || "").trim().toLowerCase();
    const filtered = allUsers.filter(
      (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
    el.usersTableBody.innerHTML = "";
    filtered.forEach((u) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>
          <strong>${escapeHtml(u.name)}</strong> ${u.is_admin ? '<span class="tag">Admin</span>' : ""}<br />
          <span style="color:var(--text-muted);font-size:11.5px">${escapeHtml(u.email)}</span>
        </td>
        <td>
          <select class="inline-select row-plan">
            <option value="free" ${u.plan === "free" ? "selected" : ""}>Ücretsiz</option>
            <option value="annual" ${u.plan === "annual" ? "selected" : ""}>Yıllık Pro</option>
          </select>
        </td>
        <td><input class="inline-input row-credits" type="number" min="0" value="${u.free_credits}" /></td>
        <td><span style="color:var(--text-muted)">${escapeHtml(u.plan_expires_at || "—")}</span></td>
        <td><button class="ghost-btn small-btn row-save" type="button">Kaydet</button></td>
      `;
      tr.querySelector(".row-save").addEventListener("click", async () => {
        const plan = tr.querySelector(".row-plan").value;
        const free_credits = parseInt(tr.querySelector(".row-credits").value, 10) || 0;
        await api("/api/admin/users/update", "POST", { user_id: u.id, plan, free_credits });
        await loadOverview();
      });
      el.usersTableBody.appendChild(tr);
    });
  }

  function renderSubs(subs) {
    el.subsCountTag.textContent = `${subs.length} kayıt`;
    el.subsTableBody.innerHTML = "";
    if (subs.length === 0) {
      el.subsTableBody.innerHTML = `<tr><td colspan="5" style="color:var(--text-muted)">Henüz abonelik kaydı yok.</td></tr>`;
      return;
    }
    subs.forEach((s) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(s.email || "—")}</td>
        <td><code>${escapeHtml(s.product_id)}</code></td>
        <td><span class="tag">${escapeHtml(s.status)}</span></td>
        <td>${escapeHtml(s.expires_at || "—")}</td>
        <td><code style="font-size:11px">${escapeHtml(s.purchase_token.slice(0, 24))}...</code></td>
      `;
      el.subsTableBody.appendChild(tr);
    });
  }

  async function loadOverview() {
    const data = await api("/api/admin/overview");
    el.statTotalUsers.textContent = String(data.stats.total_users);
    el.statFreeUsers.textContent = String(data.stats.free_users);
    el.statAnnualUsers.textContent = String(data.stats.annual_users);
    el.statRevenue.textContent = `${data.stats.estimated_revenue_tl} ₺`;

    el.setAnnualPrice.value = data.settings.annual_price_tl || "749";
    el.setFreeCredits.value = data.settings.free_credits_default || "5";
    el.setGuestCredits.value = data.settings.guest_credits_default || "2";
    el.setProductId.value = data.settings.google_play_product_id || "promtale_annual_749";
    el.setPackageName.value = data.settings.google_play_package || "com.promtale.app";

    allUsers = data.users;
    renderUsers();
    renderSubs(data.subscriptions);
    await loadAdminContests();
  }

  async function loadAdminContests() {
    const cData = await api("/api/contests");
    el.adminContestsList.innerHTML = "";
    (cData.contests || []).forEach((c) => {
      const row = document.createElement("div");
      row.className = "saved-item";
      row.innerHTML = `
        <span><strong>${escapeHtml(c.title)}</strong> (${c.period_type === "weekly" ? "Haftalık" : "Aylık"} · ${escapeHtml(c.theme)})</span>
        <button class="ghost-btn small-btn toggle-c" type="button">${c.status === "active" ? "Kapat" : "Aç"}</button>
      `;
      row.querySelector(".toggle-c").addEventListener("click", async () => {
        await api("/api/admin/contests/toggle", "POST", {
          contest_id: c.id,
          status: c.status === "active" ? "closed" : "active"
        });
        await loadAdminContests();
      });
      el.adminContestsList.appendChild(row);
    });

    const entries = cData.entries || [];
    el.contestAdminCountTag.textContent = `${entries.length} video`;
    el.adminContestEntriesBody.innerHTML = "";
    if (entries.length === 0) {
      el.adminContestEntriesBody.innerHTML = `<tr><td colspan="4" style="color:var(--text-muted)">Havuzda henüz video yok.</td></tr>`;
      return;
    }
    entries.forEach((e) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(e.author_name)}</td>
        <td>${escapeHtml(e.title)}</td>
        <td><strong>${e.votes_count}</strong></td>
        <td><button class="ghost-btn small-btn del-entry" type="button">Sil</button></td>
      `;
      tr.querySelector(".del-entry").addEventListener("click", async () => {
        await api("/api/admin/contests/delete-entry", "POST", { entry_id: e.id });
        await loadAdminContests();
      });
      el.adminContestEntriesBody.appendChild(tr);
    });
  }

  async function checkAdminSession() {
    try {
      const data = await api("/api/me");
      if (data.user && data.user.is_admin) {
        el.authScreen.classList.add("hidden");
        el.adminShell.classList.remove("hidden");
        await loadOverview();
        return;
      }
    } catch {}
    el.adminShell.classList.add("hidden");
    el.authScreen.classList.remove("hidden");
  }

  el.loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    el.authMsg.classList.add("hidden");
    try {
      const data = await api("/api/login", "POST", {
        email: el.adminEmail.value,
        password: el.adminPassword.value
      });
      if (!data.user?.is_admin) {
        showAuthError("Bu hesap yönetici (Admin) yetkisine sahip değil.");
        return;
      }
      await checkAdminSession();
    } catch (err) {
      showAuthError(err.message);
    }
  });

  el.settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/admin/settings", "POST", {
      annual_price_tl: el.setAnnualPrice.value,
      free_credits_default: el.setFreeCredits.value,
      guest_credits_default: el.setGuestCredits.value,
      google_play_product_id: el.setProductId.value,
      google_play_package: el.setPackageName.value
    });
    el.settingsSavedMsg.textContent = "Ayarlar kaydedildi ve uygulamaya yansıtıldı.";
    el.settingsSavedMsg.classList.remove("hidden");
    await loadOverview();
  });

  el.createContestForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/admin/contests/create", "POST", {
      title: el.newContestTitle.value,
      period_type: el.newContestPeriod.value,
      theme: el.newContestTheme.value
    });
    el.newContestTitle.value = "";
    await loadAdminContests();
  });

  el.userSearchInput.addEventListener("input", renderUsers);
  el.refreshBtn.addEventListener("click", loadOverview);
  el.logoutBtn.addEventListener("click", async () => {
    await api("/api/logout", "POST", {});
    await checkAdminSession();
  });

  const adminCredsForm = document.getElementById("adminCredsForm");
  const newAdminEmail = document.getElementById("newAdminEmail");
  const newAdminPassword = document.getElementById("newAdminPassword");
  const adminCredsMsg = document.getElementById("adminCredsMsg");

  adminCredsForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!adminCredsMsg) return;
    adminCredsMsg.classList.add("hidden");
    try {
      const res = await api("/api/admin/change-credentials", "POST", {
        email: newAdminEmail.value,
        password: newAdminPassword.value
      });
      newAdminPassword.value = "";
      adminCredsMsg.textContent = `Yönetici bilgileri güncellendi (${res.email}).`;
      adminCredsMsg.classList.remove("hidden");
    } catch (err) {
      adminCredsMsg.textContent = err.message;
      adminCredsMsg.classList.remove("hidden");
    }
  });

  checkAdminSession();
})();
