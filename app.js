// Simple Blog SPA using localStorage

const STORAGE_KEY = 'simple_blog_posts_v1';
const USERS_KEY = 'simple_blog_users_v1';
const SESSION_KEY = 'simple_blog_session_v1';

function readPosts() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value ? JSON.parse(value) : [];
  } catch (_) {
    return [];
  }
}

function writePosts(posts) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(posts));
}

function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function getPostById(id) {
  return readPosts().find(p => p.id === id) || null;
}

function upsertPost(post) {
  const posts = readPosts();
  const index = posts.findIndex(p => p.id === post.id);
  if (index >= 0) {
    posts[index] = post;
  } else {
    posts.unshift(post);
  }
  writePosts(posts);
}

function deletePost(id) {
  const posts = readPosts().filter(p => p.id !== id);
  writePosts(posts);
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleString();
}

// Views
function renderList() {
  const posts = readPosts();
  const session = currentUser();
  if (posts.length === 0) {
    return `
      <section class="empty">
        <p>No posts yet.</p>
        <p>${session ? '<a class="button primary" href="#/new">Create your first post</a>' : '<a class="button" href="#/signin">Sign in to post</a>'}</p>
      </section>
    `;
  }
  const items = renderPostsGrid(posts);
  return `
    <section>
      <div class="list">${items}</div>
    </section>
  `;
}

function renderForm(existing) {
  const title = existing ? 'Edit Post' : 'New Post';
  if (!requireAuth()) return '';
  return `
    <h2>${title}</h2>
    <form id="post-form">
      <div class="form-row">
        <label for="title">Title</label>
        <input id="title" name="title" type="text" required value="${escapeAttr(existing?.title || '')}">
      </div>
      <div class="form-row">
        <label for="author">Author</label>
        <input id="author" name="author" type="text" placeholder="Your name" value="${escapeAttr(existing?.author || '')}">
      </div>
      <div class="form-row">
        <label for="content">Content</label>
        <textarea id="content" name="content" required>${escapeHtml(existing?.content || '')}</textarea>
      </div>
      <div class="actions">
        <button class="button primary" type="submit">Save</button>
        <a class="button" href="#/">Cancel</a>
        ${existing && canManage(existing) ? `<button class="button danger" data-action="delete" data-id="${existing.id}" type="button">Delete</button>` : ''}
      </div>
    </form>
  `;
}

function renderDetail(post) {
  return `
    <article class="card">
      <h2>${escapeHtml(post.title)}</h2>
      <p class="muted author">${authorDisplay(post.ownerId, post.author || 'Anonymous')} • ${formatDate(post.updatedAt || post.createdAt)}</p>
      <div><p>${escapeHtml(post.content).replace(/\n/g, '<br>')}</p></div>
      <div class="actions" style="margin-top:12px">
        ${renderLikeShare(post)}
      </div>
      <div class="actions" style="margin-top:12px">
        <a class="button" href="#/">Back</a>
        ${canManage(post) ? `<a class="button" href="#/edit/${post.id}">Edit</a>` : ''}
        ${canManage(post) ? `<button class="button danger" data-action="delete" data-id="${post.id}">Delete</button>` : ''}
      </div>
    </article>
  `;
}

// Router
function router() {
  const app = document.getElementById('app');
  const hash = location.hash || '#/';
  const [, route, param] = hash.split('/');

  if (!route) {
    app.innerHTML = renderList();
    attachListHandlers();
    return;
  }

  if (route === 'new') {
    if (!requireAuth()) return;
    app.innerHTML = renderForm(null);
    attachFormHandlers();
    return;
  }

  if (route === 'edit' && param) {
    const post = getPostById(param);
    if (!post) { location.hash = '#/'; return; }
    if (!canManage(post)) { location.hash = `#/post/${post.id}`; return; }
    app.innerHTML = renderForm(post);
    attachFormHandlers(post);
    return;
  }

  if (route === 'post' && param) {
    const post = getPostById(param);
    if (!post) { location.hash = '#/'; return; }
    app.innerHTML = renderDetail(post);
    attachDeleteHandlers();
    attachLikeShareHandlers();
    return;
  }

  if (route === 'signup') {
    app.innerHTML = renderSignUp();
    attachSignupHandlers();
    return;
  }

  if (route === 'signin') {
    app.innerHTML = renderSignIn();
    attachSigninHandlers();
    return;
  }

  if (route === 'signout') {
    clearSession();
    renderNav();
    location.hash = '#/signin';
    return;
  }

  if (route === 'profile') {
    if (!requireAuth()) return;
    app.innerHTML = renderProfile();
    attachProfileHandlers();
    return;
  }

  if (route === 'user' && param) {
    const users = readUsers();
    const user = users.find(u => u.id === param);
    app.innerHTML = renderUserProfile(param, user || null);
    attachListHandlers();
    return;
  }

  if (route === 'search') {
    const term = decodeURIComponent(param || '').trim();
    app.innerHTML = renderSearch(term);
    attachListHandlers();
    return;
  }

  // fallback
  location.hash = '#/';
}

function attachListHandlers() {
  attachDeleteHandlers();
  attachLikeShareHandlers();
}

function attachDeleteHandlers() {
  document.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const confirmed = confirm('Delete this post?');
      if (!confirmed) return;
      deletePost(id);
      location.hash = '#/';
      router();
    });
  });
}

function attachFormHandlers(existing) {
  const form = document.getElementById('post-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const now = new Date().toISOString();
    const user = currentUser();
    const post = {
      id: existing?.id || generateId(),
      title: (data.get('title') || '').toString().trim(),
      author: (data.get('author') || user?.username || '').toString().trim(),
      content: (data.get('content') || '').toString().trim(),
      ownerId: existing?.ownerId || user?.id || null,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    if (!post.title || !post.content) {
      alert('Title and content are required.');
      return;
    }
    upsertPost(post);
    location.hash = `#/post/${post.id}`;
  });

  const delBtn = form.querySelector('[data-action="delete"]');
  if (delBtn) {
    delBtn.addEventListener('click', () => {
      const confirmed = confirm('Delete this post?');
      if (!confirmed) return;
      deletePost(existing.id);
      location.hash = '#/';
    });
  }
}

// Utilities
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function canManage(post) {
  const user = currentUser();
  if (!user) return false;
  if (user.role === 'admin') return true;
  return !!(post.ownerId && post.ownerId === user.id);
}

function authorDisplay(ownerId, fallbackName) {
  const users = readUsers();
  const user = users.find(u => u.id === ownerId);
  const name = escapeHtml(user?.displayName || user?.username || fallbackName || 'Anonymous');
  const avatar = user?.avatar || '';
  const avatarEl = avatar ? `<img class="avatar small" alt="${name}" src="${avatar}">` : `<span class=\"avatar small placeholder\">${name[0]?.toUpperCase() || '?'}</span>`;
  const inner = `${avatarEl} ${name}`;
  return ownerId ? `<a class="author" href="#/user/${ownerId}">${inner}</a>` : `<span class="author">${inner}</span>`;
}

function renderProfile() {
  const user = currentUser();
  const full = readUsers().find(u => u.id === user.id);
  const name = escapeHtml(full.username);
  const avatar = full?.avatar || '';
  const avatarEl = avatar ? `<img class="avatar" alt="${name}" src="${avatar}">` : `<span class=\"avatar placeholder\" style=\"width:64px;height:64px;font-size:18px;\">${name[0]?.toUpperCase() || '?'}</span>`;
  const myPosts = readPosts().filter(p => p.ownerId === full.id);
  return `
    <h2>Profile</h2>
    <div class="card" style="display:flex;align-items:center;gap:16px;">
      ${avatarEl}
      <div>
        <div><strong>${name}</strong></div>
        <div class="muted">Role: ${full.role}</div>
      </div>
    </div>
    <form id="avatar-form">
      <div class="form-row">
        <label for="avatar">Profile picture</label>
        <input id="avatar" name="avatar" type="file" accept="image/*">
      </div>
      <div class="actions">
        <button class="button primary" type="submit">Save</button>
        <a class="button" href="#/">Back</a>
      </div>
    </form>
    <h3>Your posts</h3>
    <section>
      <div class="list">${renderPostsGrid(myPosts)}</div>
    </section>
  `;
}

function renderUserProfile(userId, user) {
  if (!user) {
    return `
      <section class="empty">
        <p>User not found.</p>
        <p><a class="button" href="#/">Back to home</a></p>
      </section>
    `;
  }
  const name = escapeHtml(user.username);
  const avatar = user?.avatar || '';
  const avatarEl = avatar ? `<img class="avatar" alt="${name}" src="${avatar}">` : `<span class=\"avatar placeholder\" style=\"width:64px;height:64px;font-size:18px;\">${name[0]?.toUpperCase() || '?'}</span>`;
  const posts = readPosts().filter(p => p.ownerId === userId);
  const grid = posts.length ? renderPostsGrid(posts) : '<div class="empty">No posts from this user.</div>';
  return `
    <h2>${name}</h2>
    <div class="card" style="display:flex;align-items:center;gap:16px;">
      ${avatarEl}
      <div>
        <div><strong>${name}</strong></div>
        <div class="muted">${posts.length} ${posts.length === 1 ? 'post' : 'posts'}</div>
      </div>
    </div>
    <section>
      <div class="list">${grid}</div>
    </section>
  `;
}

function renderPostsGrid(posts) {
  return posts.map(p => `
    <article class="card">
      <h3><a href="#/post/${p.id}">${escapeHtml(p.title)}</a></h3>
      <p class="muted author">${authorDisplay(p.ownerId, p.author || 'Anonymous')} • ${formatDate(p.createdAt)}</p>
      <div><p>${escapeHtml(p.content).replace(/\n/g, '<br>')}</p></div>
      <div class="actions">
        ${renderLikeShare(p)}
      </div>
      ${canManage(p) ? `<div class="actions">
        <a class="button" href="#/edit/${p.id}">Edit</a>
        <button class="button danger" data-action="delete" data-id="${p.id}">Delete</button>
      </div>` : ''}
    </article>
  `).join('');
}

function renderSearch(term) {
  const posts = readPosts();
  const lower = term.toLowerCase();
  const users = readUsers();
  const filtered = posts.filter(p => {
    const author = users.find(u => u.id === p.ownerId);
    const authorName = (author?.displayName || author?.username || '').toLowerCase();
    return (
      p.title.toLowerCase().includes(lower) ||
      p.content.toLowerCase().includes(lower) ||
      authorName.includes(lower)
    );
  });
  return `
    <h2>Search</h2>
    <p class="muted">Results for "${escapeHtml(term)}" (${filtered.length})</p>
    <section>
      <div class="list">${renderPostsGrid(filtered)}</div>
    </section>
  `;
}

function renderLikeShare(post) {
  const user = currentUser();
  const liked = user ? isLikedBy(post, user.id) : false;
  const count = getLikeCount(post);
  const likeLabel = liked ? 'Unlike' : 'Like';
  return `
    <button class="button" data-action="like" data-id="${post.id}">${likeLabel} (${count})</button>
    <button class="button" data-action="share" data-id="${post.id}">Share</button>
  `;
}

function attachLikeShareHandlers() {
  document.querySelectorAll('[data-action="like"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      if (!requireAuth()) return;
      toggleLike(id);
      router();
    });
  });
  document.querySelectorAll('[data-action="share"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const url = buildPostUrl(id);
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Check out this post', url });
        } else {
          await navigator.clipboard.writeText(url);
          alert('Link copied to clipboard');
        }
      } catch (_) {
        try {
          await navigator.clipboard.writeText(url);
          alert('Link copied to clipboard');
        } catch (_) {
          alert(url);
        }
      }
    });
  });
}

function isLikedBy(post, userId) {
  const set = new Set(post.likedBy || []);
  return set.has(userId);
}

function getLikeCount(post) {
  return (post.likedBy || []).length;
}

function toggleLike(postId) {
  const user = currentUser();
  if (!user) return;
  const posts = readPosts();
  const idx = posts.findIndex(p => p.id === postId);
  if (idx === -1) return;
  const likedBy = new Set(posts[idx].likedBy || []);
  if (likedBy.has(user.id)) {
    likedBy.delete(user.id);
  } else {
    likedBy.add(user.id);
  }
  posts[idx].likedBy = Array.from(likedBy);
  writePosts(posts);
}

function buildPostUrl(postId) {
  try {
    const { origin, pathname } = window.location;
    const base = origin && origin !== 'null' ? origin : '';
    const path = pathname || '';
    return `${base}${path}#/post/${postId}`;
  } catch (_) {
    return `#/post/${postId}`;
  }
}

function attachProfileHandlers() {
  const form = document.getElementById('avatar-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('avatar');
    const file = input.files?.[0];
    if (!file) { alert('Choose an image first.'); return; }
    const dataUrl = await fileToDataUrl(file);
    const session = currentUser();
    const users = readUsers();
    const idx = users.findIndex(u => u.id === session.id);
    if (idx >= 0) {
      users[idx].avatar = dataUrl;
      writeUsers(users);
      renderNav();
      alert('Profile picture updated');
      location.hash = '#/profile';
    }
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function applyThemeFromSession() {
  const session = getSession();
  const root = document.documentElement;
  if (!session) { root.setAttribute('data-theme', 'dark'); return; }
  const user = readUsers().find(u => u.id === session.id);
  root.setAttribute('data-theme', user?.theme === 'light' ? 'light' : 'dark');
}

function updateUserTheme(theme) {
  const session = getSession();
  if (!session) return;
  const users = readUsers();
  const idx = users.findIndex(u => u.id === session.id);
  if (idx >= 0) {
    users[idx].theme = theme === 'light' ? 'light' : 'dark';
    writeUsers(users);
  }
}

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', () => {
  ensureSeedAdmin();
  applyThemeFromSession();
  renderNav();
  router();
});

// ================= AUTH =================
function readUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}
function writeUsers(users) { localStorage.setItem(USERS_KEY, JSON.stringify(users)); }

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}
function setSession(session) { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
function clearSession() { localStorage.removeItem(SESSION_KEY); }

function ensureSeedAdmin() {
  const users = readUsers();
  if (users.length === 0) {
    users.push({ id: generateId(), username: 'admin', password: 'admin', role: 'admin' });
    writeUsers(users);
  }
}

function renderNav() {
  const nav = document.getElementById('nav');
  const session = getSession();
  if (!nav) return;
  if (!session) {
    nav.innerHTML = `
      <a href="#/">Home</a>
      <span class="search">
        <input type="search" id="search-input" placeholder="Search posts...">
        <button class="button" id="search-btn">Search</button>
      </span>
      <a href="#/signin">Sign in</a>
      <a href="#/signup" class="button">Sign up</a>
    `;
  } else {
    const name = escapeHtml(session.username);
    const user = readUsers().find(u => u.id === session.id);
    const avatar = user?.avatar || '';
    const label = escapeHtml(user?.displayName || session.username);
    const avatarEl = avatar ? `<img class="avatar" alt="${label}" src="${avatar}">` : `<span class=\"avatar placeholder\">${label[0]?.toUpperCase() || '?'}</span>`;
    nav.innerHTML = `
      <a href="#/">Home</a>
      <span class="search">
        <input type="search" id="search-input" placeholder="Search posts...">
        <button class="button" id="search-btn">Search</button>
      </span>
      <a href="#/new" class="button">New Post</a>
      <span class="nav-right">
        <select id="theme-select" title="Theme">
          <option value="dark" ${user?.theme !== 'light' ? 'selected' : ''}>Dark</option>
          <option value="light" ${user?.theme === 'light' ? 'selected' : ''}>Light</option>
        </select>
        <a href="#/profile" title="Profile">${avatarEl}</a>
        <span class="muted">${label} (${session.role})</span>
        <a href="#/signout">Sign out</a>
      </span>
    `;
    const sel = document.getElementById('theme-select');
    if (sel) {
      sel.addEventListener('change', () => {
        updateUserTheme(sel.value);
        applyThemeFromSession();
      });
    }

    const q = document.getElementById('search-input');
    const btn = document.getElementById('search-btn');
    const go = () => {
      const term = (q.value || '').trim();
      location.hash = `#/search/${encodeURIComponent(term)}`;
    };
    if (btn) btn.addEventListener('click', go);
    if (q) q.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  }
}

function currentUser() { return getSession(); }

function requireAuth() {
  if (!currentUser()) {
    location.hash = '#/signin';
    return false;
  }
  return true;
}

// Auth views
function renderSignUp() {
  return `
    <h2>Sign up</h2>
    <form id="signup-form">
      <div class="form-row">
        <label for="su-username">Username</label>
        <input id="su-username" name="username" type="text" required>
      </div>
      <div class="form-row">
        <label for="su-displayName">Display name</label>
        <input id="su-displayName" name="displayName" type="text" placeholder="How your name appears">
      </div>
      <div class="form-row">
        <label for="su-password">Password</label>
        <input id="su-password" name="password" type="password" required>
      </div>
      <div class="form-row">
        <label for="su-bio">Bio</label>
        <textarea id="su-bio" name="bio" placeholder="Tell us about yourself"></textarea>
      </div>
      <div class="form-row">
        <label for="su-avatar">Profile picture</label>
        <input id="su-avatar" name="avatar" type="file" accept="image/*">
      </div>
      <div class="form-row">
        <label for="su-role">Role</label>
        <select id="su-role" name="role">
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <div class="form-row">
        <label for="su-theme">Theme</label>
        <select id="su-theme" name="theme">
          <option value="dark" selected>Dark</option>
          <option value="light">Light</option>
        </select>
      </div>
      <div class="actions">
        <button class="button primary" type="submit">Create account</button>
        <a class="button" href="#/signin">Have an account? Sign in</a>
      </div>
    </form>
  `;
}

function attachSignupHandlers() {
  const form = document.getElementById('signup-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const username = (data.get('username') || '').toString().trim();
    const displayName = (data.get('displayName') || '').toString().trim();
    const password = (data.get('password') || '').toString();
    const bio = (data.get('bio') || '').toString();
    const role = (data.get('role') || 'user').toString();
    const theme = (data.get('theme') || 'dark').toString() === 'light' ? 'light' : 'dark';
    if (!username || !password) { alert('Username and password are required.'); return; }
    const users = readUsers();
    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      alert('Username already exists.');
      return;
    }
    let avatar = '';
    const file = document.getElementById('su-avatar').files?.[0];
    if (file) {
      try { avatar = await fileToDataUrl(file); } catch (_) {}
    }
    const user = { id: generateId(), username, password, role, theme, displayName, bio, avatar };
    users.push(user);
    writeUsers(users);
    setSession({ id: user.id, username: user.username, role: user.role });
    applyThemeFromSession();
    renderNav();
    location.hash = '#/';
  });
}

function renderSignIn() {
  return `
    <h2>Sign in</h2>
    <form id="signin-form">
      <div class="form-row">
        <label for="si-username">Username</label>
        <input id="si-username" name="username" type="text" required>
      </div>
      <div class="form-row">
        <label for="si-password">Password</label>
        <input id="si-password" name="password" type="password" required>
      </div>
      <div class="actions">
        <button class="button primary" type="submit">Sign in</button>
        <a class="button" href="#/signup">Create account</a>
      </div>
    </form>
  `;
}

function attachSigninHandlers() {
  const form = document.getElementById('signin-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const username = (data.get('username') || '').toString().trim();
    const password = (data.get('password') || '').toString();
    const user = readUsers().find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);
    if (!user) { alert('Invalid credentials'); return; }
    setSession({ id: user.id, username: user.username, role: user.role });
    applyThemeFromSession();
    renderNav();
    location.hash = '#/';
  });
}


