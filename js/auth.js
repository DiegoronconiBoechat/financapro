/* ==========================================================================
   FinançaPro — Autenticação Local, Foto de Perfil e Tema Claro/Escuro
   ========================================================================== */

(function () {
  "use strict";

  const USERS_KEY = "financapro_users_v1";
  const SESSION_KEY = "financapro_session_v1";
  const THEME_KEY = "financapro_theme_v1";

  let authMode = "login"; // "login" | "register"
  let pendingPhotoDataUrl = "";

  function getUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || []; }
    catch (e) { return []; }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); }
    catch (e) { return null; }
  }

  function saveSession(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function getInitials(name) {
    const parts = String(name || "FP").trim().split(/\s+/).filter(Boolean);
    const first = parts[0] ? parts[0][0] : "";
    const second = parts[1] ? parts[1][0] : (parts[0] && parts[0][1] ? parts[0][1] : "");
    return (first + second).toUpperCase() || "FP";
  }

  // ==================== TEMA CLARO / ESCURO ====================
  function applyTheme(theme) {
    const isDark = theme === "dark";
    const resolved = isDark ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_KEY, resolved);

    // Atualiza ícones da topbar
    const moonIcon = document.getElementById("moonIcon");
    const sunIcon = document.getElementById("sunIcon");
    if (moonIcon && sunIcon) {
      moonIcon.hidden = isDark;
      sunIcon.hidden = !isDark;
    }

    // Atualiza botão da tela de login
    const loginIcon = document.getElementById("loginThemeIcon");
    const loginText = document.getElementById("loginThemeText");
    if (loginIcon && loginText) {
      loginIcon.textContent = isDark ? "☀️" : "🌙";
      loginText.textContent = isDark ? "Claro" : "Escuro";
    }

    window.dispatchEvent(new CustomEvent("financapro:themechange", { detail: { theme: resolved } }));
  }

  function toggleTheme(e) {
    if (e) e.stopImmediatePropagation();
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || "light";
    applyTheme(saved);

    const loginBtn = document.getElementById("loginThemeToggleBtn");
    if (loginBtn) loginBtn.addEventListener("click", toggleTheme);

    // Captura o clique antes do app.js para evitar alternância dupla
    const topbarBtn = document.getElementById("themeToggleBtn");
    if (topbarBtn) topbarBtn.addEventListener("click", toggleTheme, true);
  }

  // ==================== UPLOAD E REDIMENSIONAMENTO DE FOTO ====================
  function resizeImageToBase64(file, maxSize, callback) {
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        callback(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function updateAvatarPreview(photoUrl, name) {
    const preview = document.getElementById("authAvatarPreview");
    const removeBtn = document.getElementById("authRemovePhotoBtn");
    if (!preview) return;
    if (photoUrl) {
      preview.innerHTML = '<img src="' + photoUrl + '" alt="Foto de perfil" />';
      if (removeBtn) removeBtn.hidden = false;
    } else {
      preview.innerHTML = "<span>" + getInitials(name) + "</span>";
      if (removeBtn) removeBtn.hidden = true;
    }
  }

  // ==================== SINCRONIZA USUÁRIO NO PAINEL ====================
  function applyUserToDashboard(user) {
    if (!user) return;
    window.dispatchEvent(new CustomEvent("financapro:authchange", { detail: { user: user } }));

    const renderAvatar = function (el) {
      if (!el) return;
      if (user.photo) {
        el.style.background = "transparent";
        el.innerHTML = '<img src="' + user.photo + '" alt="' + user.name + '" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />';
      } else {
        el.textContent = getInitials(user.name);
      }
    };

    const setText = function (id, text) {
      const el = document.getElementById(id);
      if (el && text) el.textContent = text;
    };

    const sync = function () {
      renderAvatar(document.getElementById("sidebarAvatar"));
      renderAvatar(document.getElementById("profileHeroAvatar"));
      setText("sidebarProfileName", user.name);
      setText("topbarProfileLabel", user.name.split(" ")[0]);
      setText("profileHeroName", user.name);
      setText("profileHeroEmail", user.email);
    };

    sync();
    setTimeout(sync, 250);
  }

  // ==================== CONTROLE DE AUTENTICAÇÃO ====================
  function showError(msg) {
    const box = document.getElementById("authErrorBox");
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.textContent = "";
    } else {
      box.hidden = false;
      box.textContent = msg;
    }
  }

  function setAuthMode(mode) {
    authMode = mode;
    showError("");
    document.querySelectorAll("[data-auth-tab]").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.authTab === mode);
    });
    const nameGroup = document.getElementById("authNameGroup");
    const nameInput = document.getElementById("authName");
    const submitBtn = document.getElementById("authSubmitBtn");

    if (mode === "register") {
      if (nameGroup) nameGroup.hidden = false;
      if (nameInput) nameInput.required = true;
      if (submitBtn) submitBtn.textContent = "Criar Conta e Entrar";
    } else {
      if (nameGroup) nameGroup.hidden = true;
      if (nameInput) nameInput.required = false;
      if (submitBtn) submitBtn.textContent = "Entrar no Painel";
    }
  }

  function initAuth() {
    const overlay = document.getElementById("authOverlay");
    const form = document.getElementById("authForm");
    const photoInput = document.getElementById("authPhotoInput");
    const removePhotoBtn = document.getElementById("authRemovePhotoBtn");
    const nameInput = document.getElementById("authName");
    const logoutBtn = document.getElementById("logoutBtn");

    // Se já houver sessão ativa, entra direto
    const session = getSession();
    if (session) {
      if (overlay) overlay.hidden = true;
      applyUserToDashboard(session);
    } else {
      if (overlay) overlay.hidden = false;
      if (getUsers().length === 0) setAuthMode("register");
    }

    // Troca de abas (Entrar / Criar Conta)
    document.querySelectorAll("[data-auth-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () { setAuthMode(btn.dataset.authTab); });
    });

    // Atualiza iniciais ao digitar o nome
    if (nameInput) {
      nameInput.addEventListener("input", function () {
        if (!pendingPhotoDataUrl) updateAvatarPreview("", nameInput.value);
      });
    }

    // Upload da foto de perfil
    if (photoInput) {
      photoInput.addEventListener("change", function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        resizeImageToBase64(file, 256, function (dataUrl) {
          pendingPhotoDataUrl = dataUrl;
          updateAvatarPreview(pendingPhotoDataUrl, nameInput ? nameInput.value : "");
        });
      });
    }

    // Remover foto selecionada
    if (removePhotoBtn) {
      removePhotoBtn.addEventListener("click", function () {
        pendingPhotoDataUrl = "";
        if (photoInput) photoInput.value = "";
        updateAvatarPreview("", nameInput ? nameInput.value : "");
      });
    }

    // Envio do formulário
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        showError("");
        const email = document.getElementById("authEmail").value.trim().toLowerCase();
        const password = document.getElementById("authPassword").value;
        const name = (document.getElementById("authName").value || "").trim();
        const users = getUsers();

        if (authMode === "register") {
          if (!name) return showError("Informe seu nome completo.");
          if (password.length < 4) return showError("A senha deve ter pelo menos 4 caracteres.");
          if (users.some(function (u) { return u.email === email; })) {
            return showError("Já existe uma conta cadastrada com este e-mail.");
          }
          const newUser = {
            id: "u" + Date.now(),
            name: name,
            email: email,
            password: password,
            photo: pendingPhotoDataUrl
          };
          users.push(newUser);
          saveUsers(users);
          saveSession(newUser);
          if (overlay) overlay.hidden = true;
          applyUserToDashboard(newUser);
        } else {
          const found = users.find(function (u) { return u.email === email && u.password === password; });
          if (!found) {
            return showError('E-mail ou senha inválidos. Se ainda não tem conta, clique em "Criar Conta".');
          }
          if (pendingPhotoDataUrl) {
            found.photo = pendingPhotoDataUrl;
            saveUsers(users);
          }
          saveSession(found);
          if (overlay) overlay.hidden = true;
          applyUserToDashboard(found);
        }
      });
    }

    // Logout
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        clearSession();
        pendingPhotoDataUrl = "";
        if (form) form.reset();
        updateAvatarPreview("", "FP");
        setAuthMode("login");
        if (overlay) overlay.hidden = false;
      });
    }
  }

  // Permite que o app.js atualize a sessão quando o usuário edita o perfil lá dentro
  window.FinanceAuth = {
    updateSessionProfile: function (patch) {
      const session = getSession();
      if (!session) return;
      const updated = Object.assign({}, session, patch);
      saveSession(updated);
      const users = getUsers();
      const idx = users.findIndex(function (u) { return u.id === updated.id || u.email === session.email; });
      if (idx !== -1) {
        users[idx] = Object.assign({}, users[idx], patch);
        saveUsers(users);
      }
    },
    deleteCurrentAccount: function () {
      const session = getSession();
      if (session) {
        const remaining = getUsers().filter(function (u) {
          return u.id !== session.id && u.email !== session.email;
        });
        saveUsers(remaining);
      }
      clearSession();
      pendingPhotoDataUrl = "";
      const form = document.getElementById("authForm");
      const overlay = document.getElementById("authOverlay");
      if (form) form.reset();
      updateAvatarPreview("", "FP");
      setAuthMode(getUsers().length === 0 ? "register" : "login");
      if (overlay) overlay.hidden = false;
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initAuth();
  });
})();
