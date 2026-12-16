/* ==========================================================================
   Cadence — Corporate & Private Task Workspace
   Client-side state, persistence, filtering, privacy shield & interactions
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'cadence_tasks_v1';
  const PREFS_KEY = 'cadence_prefs_v1';

  const PRIORITY_WEIGHT = { urgent: 3, high: 2, normal: 1 };
  const PRIORITY_LABELS = {
    urgent: 'P1 · Urgent',
    high: 'P2 · High',
    normal: 'P3 · Normal',
  };

  function getTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getOffsetIso(days) {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function createSeedTasks() {
    const today = getTodayIso();
    const tomorrow = getOffsetIso(1);
    const nextWeek = getOffsetIso(4);
    const now = Date.now();

    return [
      {
        id: 'seed-corp-1',
        title: 'Finalize Q4 board deck & revenue slide',
        notes: 'Confirm APAC margin numbers with Finance before 3:00 PM sync.',
        workspace: 'corporate',
        priority: 'urgent',
        due: today,
        category: 'Leadership',
        pinned: true,
        completed: false,
        createdAt: now - 500000,
      },
      {
        id: 'seed-corp-2',
        title: 'Send contract renewal summary to Meridian client team',
        notes: 'Include revised SLA tiers and onboarding timeline.',
        workspace: 'corporate',
        priority: 'high',
        due: today,
        category: 'Client',
        pinned: false,
        completed: false,
        createdAt: now - 400000,
      },
      {
        id: 'seed-corp-3',
        title: 'Prepare 1:1 performance check-in notes for engineering leads',
        notes: 'Review hiring roadmap and Q1 promotion nominations.',
        workspace: 'corporate',
        priority: 'normal',
        due: tomorrow,
        category: '1:1 Review',
        pinned: false,
        completed: false,
        createdAt: now - 300000,
      },
      {
        id: 'seed-corp-4',
        title: 'Approve cloud infrastructure vendor invoice',
        notes: 'Submitted in procurement portal — verify annual discount.',
        workspace: 'corporate',
        priority: 'normal',
        due: nextWeek,
        category: 'Finance',
        pinned: false,
        completed: true,
        createdAt: now - 250000,
      },
      {
        id: 'seed-priv-1',
        title: 'Book annual health checkup & blood panel',
        notes: 'Morning fasting slot preferred before 9 AM.',
        workspace: 'private',
        priority: 'high',
        due: today,
        category: 'Health',
        pinned: true,
        completed: false,
        createdAt: now - 200000,
      },
      {
        id: 'seed-priv-2',
        title: 'Review monthly SIP allocations & tax-saving investments',
        notes: 'Rebalance equity/debt split before month-end.',
        workspace: 'private',
        priority: 'normal',
        due: tomorrow,
        category: 'Personal Finance',
        pinned: false,
        completed: false,
        createdAt: now - 150000,
      },
      {
        id: 'seed-priv-3',
        title: 'Reserve dinner table for Friday evening with family',
        notes: 'Check outdoor seating availability.',
        workspace: 'private',
        priority: 'normal',
        due: nextWeek,
        category: 'Family',
        pinned: false,
        completed: false,
        createdAt: now - 100000,
      },
    ];
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedTasks();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : createSeedTasks();
    } catch {
      return createSeedTasks();
    }
  }

  function loadPrefs() {
    const prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const defaults = {
      workspace: 'all',
      composerWorkspace: 'corporate',
      filter: 'active',
      sort: 'priority',
      layout: 'split',
      privacyMode: false,
      theme: prefersDark ? 'dark' : 'light',
    };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  const state = {
    tasks: loadTasks(),
    prefs: loadPrefs(),
    search: '',
    lastDeleted: null,
    toastTimer: null,
  };

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
    } catch {
      // Ignore quota errors in restricted storage environments
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
    } catch {
      // Ignore storage errors
    }
  }

  // DOM References
  const el = {
    todayDateLabel: document.getElementById('todayDateLabel'),
    privacyToggleBtn: document.getElementById('privacyToggleBtn'),
    privacyToggleLabel: document.getElementById('privacyToggleLabel'),
    privacyDisableBtn: document.getElementById('privacyDisableBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIconSun: document.getElementById('themeIconSun'),
    themeIconMoon: document.getElementById('themeIconMoon'),

    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    countAll: document.getElementById('countAll'),
    countCorporate: document.getElementById('countCorporate'),
    countPrivate: document.getElementById('countPrivate'),
    progressFill: document.getElementById('progressFill'),
    progressMeta: document.getElementById('progressMeta'),

    layoutToggleGroup: document.getElementById('layoutToggleGroup'),
    layoutSplitBtn: document.getElementById('layoutSplitBtn'),
    layoutUnifiedBtn: document.getElementById('layoutUnifiedBtn'),

    composerForm: document.getElementById('taskComposerForm'),
    newTaskTitle: document.getElementById('newTaskTitle'),
    composerWsButtons: Array.from(document.querySelectorAll('.ws-choice')),
    newTaskPriority: document.getElementById('newTaskPriority'),
    newTaskDue: document.getElementById('newTaskDue'),
    newTaskCategory: document.getElementById('newTaskCategory'),

    filterButtons: Array.from(document.querySelectorAll('.filter-pill')),
    searchInput: document.getElementById('searchTasksInput'),
    sortSelect: document.getElementById('sortTasksSelect'),
    boardContainer: document.getElementById('boardContainer'),

    clearCompletedBtn: document.getElementById('clearCompletedBtn'),
    exportJsonBtn: document.getElementById('exportJsonBtn'),
    importJsonBtn: document.getElementById('importJsonBtn'),
    importFileInput: document.getElementById('importFileInput'),

    editModalBackdrop: document.getElementById('editModalBackdrop'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    cancelModalBtn: document.getElementById('cancelModalBtn'),
    deleteModalTaskBtn: document.getElementById('deleteModalTaskBtn'),
    editTaskForm: document.getElementById('editTaskForm'),
    editTaskId: document.getElementById('editTaskId'),
    editTaskTitle: document.getElementById('editTaskTitle'),
    editTaskNotes: document.getElementById('editTaskNotes'),
    editTaskWorkspace: document.getElementById('editTaskWorkspace'),
    editTaskPriority: document.getElementById('editTaskPriority'),
    editTaskDue: document.getElementById('editTaskDue'),
    editTaskCategory: document.getElementById('editTaskCategory'),

    toastBar: document.getElementById('toastBar'),
    toastMessage: document.getElementById('toastMessage'),
    toastActionBtn: document.getElementById('toastActionBtn'),
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDueDate(isoDate, isCompleted) {
    if (!isoDate) return null;
    const today = getTodayIso();
    const tomorrow = getOffsetIso(1);

    if (isoDate === today) {
      return { text: 'Today', cls: isCompleted ? '' : 'is-today' };
    }
    if (isoDate === tomorrow) {
      return { text: 'Tomorrow', cls: '' };
    }

    const parts = isoDate.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2]);
    const label = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

    if (isoDate < today && !isCompleted) {
      return { text: `Overdue · ${label}`, cls: 'is-overdue' };
    }
    return { text: label, cls: '' };
  }

  function showToast(message, actionText, onAction) {
    clearTimeout(state.toastTimer);
    el.toastMessage.textContent = message;
    if (actionText && onAction) {
      el.toastActionBtn.textContent = actionText;
      el.toastActionBtn.style.display = 'inline';
      el.toastActionBtn.onclick = () => {
        onAction();
        hideToast();
      };
    } else {
      el.toastActionBtn.style.display = 'none';
      el.toastActionBtn.onclick = null;
    }
    el.toastBar.classList.add('is-visible');
    state.toastTimer = setTimeout(hideToast, 4500);
  }

  function hideToast() {
    el.toastBar.classList.remove('is-visible');
  }

  function applyTheme() {
    const isDark = state.prefs.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    el.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    el.themeIconSun.style.display = isDark ? 'block' : 'none';
    el.themeIconMoon.style.display = isDark ? 'none' : 'block';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#111316' : '#f6f4ef');
    }
  }

  function applyPrivacyMode() {
    const on = Boolean(state.prefs.privacyMode);
    document.body.classList.toggle('privacy-mode', on);
    el.privacyToggleBtn.setAttribute('aria-pressed', String(on));
    el.privacyToggleLabel.textContent = on ? 'Private Shielded' : 'Screen-Share Safe';
  }

  function syncComposerWorkspace(ws) {
    state.prefs.composerWorkspace = ws;
    el.composerWsButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.choice === ws));
    });
    el.newTaskTitle.placeholder =
      ws === 'corporate'
        ? 'Add a corporate deliverable, meeting follow-up, or action item...'
        : 'Add a private errand, health reminder, or personal goal...';
  }

  function filterAndSortTasks(tasks) {
    const today = getTodayIso();
    const query = state.search.trim().toLowerCase();

    const filtered = tasks.filter((t) => {
      if (state.prefs.filter === 'active' && t.completed) return false;
      if (state.prefs.filter === 'completed' && !t.completed) return false;
      if (state.prefs.filter === 'today' && (t.completed || t.due !== today)) return false;
      if (
        state.prefs.filter === 'priority' &&
        (t.completed || (t.priority !== 'urgent' && t.priority !== 'high'))
      ) {
        return false;
      }

      if (query) {
        // When screen-share privacy is active, never leak private tasks via search
        if (state.prefs.privacyMode && t.workspace === 'private') return false;
        const hay = `${t.title} ${t.notes || ''} ${t.category || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

      if (state.prefs.sort === 'priority') {
        const diff = (PRIORITY_WEIGHT[b.priority] || 1) - (PRIORITY_WEIGHT[a.priority] || 1);
        if (diff !== 0) return diff;
        if (a.due && b.due && a.due !== b.due) return a.due.localeCompare(b.due);
        if (a.due && !b.due) return -1;
        if (!a.due && b.due) return 1;
        return b.createdAt - a.createdAt;
      }

      if (state.prefs.sort === 'due') {
        if (a.due && b.due && a.due !== b.due) return a.due.localeCompare(b.due);
        if (a.due && !b.due) return -1;
        if (!a.due && b.due) return 1;
        return (PRIORITY_WEIGHT[b.priority] || 1) - (PRIORITY_WEIGHT[a.priority] || 1);
      }

      return b.createdAt - a.createdAt;
    });

    return filtered;
  }

  function renderTaskRow(task, showWorkspaceBadge) {
    const dueInfo = formatDueDate(task.due, task.completed);
    const prioClass =
      task.priority === 'urgent'
        ? 'meta-prio-urgent'
        : task.priority === 'high'
        ? 'meta-prio-high'
        : 'meta-prio-normal';

    const wsBadge = showWorkspaceBadge
      ? `<span class="meta-tag ${
          task.workspace === 'corporate' ? 'meta-ws-corp' : 'meta-ws-priv'
        }">${task.workspace === 'corporate' ? 'Corporate' : 'Private'}</span>`
      : '';

    const catBadge = task.category
      ? `<span class="meta-tag meta-category">${escapeHtml(task.category)}</span>`
      : '';

    const dueBadge = dueInfo
      ? `<span class="meta-due ${dueInfo.cls}">${escapeHtml(dueInfo.text)}</span>`
      : '';

    const notesHtml = task.notes
      ? `<p class="task-notes">${escapeHtml(task.notes)}</p>`
      : '';

    return `
      <li class="task-item ${task.completed ? 'is-completed' : ''} ${task.pinned ? 'is-pinned' : ''}" data-id="${escapeHtml(task.id)}" data-ws="${task.workspace}">
        <button
          type="button"
          class="task-check"
          role="checkbox"
          aria-checked="${task.completed ? 'true' : 'false'}"
          aria-label="Mark '${escapeHtml(task.title)}' as ${task.completed ? 'incomplete' : 'complete'}"
          data-action="toggle"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </button>

        <div class="task-body" data-action="edit" tabindex="0" role="button" aria-label="Edit task ${escapeHtml(task.title)}">
          <div class="task-top-line">
            <p class="task-title">${escapeHtml(task.title)}</p>
          </div>
          ${notesHtml}
          <div class="task-meta">
            ${wsBadge}
            <span class="meta-tag ${prioClass}">${PRIORITY_LABELS[task.priority] || 'P3 · Normal'}</span>
            ${catBadge}
            ${dueBadge}
          </div>
        </div>

        <div class="task-actions">
          <button
            type="button"
            class="row-icon-btn ${task.pinned ? 'is-pinned-active' : ''}"
            data-action="pin"
            aria-label="${task.pinned ? 'Unpin task' : 'Pin task to top'}"
            title="${task.pinned ? 'Unpin' : 'Pin to top'}"
          >
            <svg viewBox="0 0 24 24" fill="${task.pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
          <button
            type="button"
            class="row-icon-btn is-delete"
            data-action="delete"
            aria-label="Delete task"
            title="Delete task"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
          </button>
        </div>
      </li>
    `;
  }

  function renderPanel({ panelKey, title, badgeText, badgeClass, tasks, showWorkspaceBadge, emptyTitle, emptyDesc }) {
    const activeCount = tasks.filter((t) => !t.completed).length;
    const listHtml =
      tasks.length > 0
        ? `<ul class="task-list">${tasks.map((t) => renderTaskRow(t, showWorkspaceBadge)).join('')}</ul>`
        : `<div class="empty-state">
             <p class="empty-state-title">${escapeHtml(emptyTitle)}</p>
             <p class="empty-state-desc">${escapeHtml(emptyDesc)}</p>
           </div>`;

    const shieldHtml =
      panelKey === 'private'
        ? `<div class="private-shield-overlay">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
               <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
               <line x1="9" y1="12" x2="15" y2="12" />
             </svg>
             <h3>Private Tasks Shielded</h3>
             <p>Hidden for screen sharing. Your ${activeCount} active private item${activeCount === 1 ? '' : 's'} remain safely stored.</p>
             <button type="button" class="btn-subtle" data-action="disable-privacy">Reveal Private Tasks</button>
           </div>`
        : '';

    return `
      <article class="task-panel" data-panel="${panelKey}">
        <header class="panel-header">
          <div class="panel-title-wrap">
            ${badgeText ? `<span class="panel-badge ${badgeClass}">${badgeText}</span>` : ''}
            <h2 class="panel-heading">${escapeHtml(title)}</h2>
          </div>
          <span class="panel-count">${tasks.length} shown</span>
        </header>
        <div class="panel-body-masked">
          ${shieldHtml}
          ${listHtml}
        </div>
      </article>
    `;
  }

  function render() {
    // Update tab active states & counts (active / remaining tasks)
    const corpActive = state.tasks.filter((t) => t.workspace === 'corporate' && !t.completed).length;
    const privActive = state.tasks.filter((t) => t.workspace === 'private' && !t.completed).length;
    el.countAll.textContent = String(corpActive + privActive);
    el.countCorporate.textContent = String(corpActive);
    el.countPrivate.textContent = String(privActive);

    el.tabButtons.forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.workspace === state.prefs.workspace));
    });

    // Update completion progress bar for active workspace scope
    const scopedTasks =
      state.prefs.workspace === 'all'
        ? state.tasks
        : state.tasks.filter((t) => t.workspace === state.prefs.workspace);
    const doneCount = scopedTasks.filter((t) => t.completed).length;
    const totalCount = scopedTasks.length;
    const pct = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);
    el.progressFill.style.width = `${pct}%`;
    el.progressMeta.textContent = `${doneCount}/${totalCount}`;

    // Layout toggle visibility (only relevant in "All Tasks" tab)
    const showLayoutToggle = state.prefs.workspace === 'all';
    el.layoutToggleGroup.style.visibility = showLayoutToggle ? 'visible' : 'hidden';
    el.layoutSplitBtn.setAttribute('aria-pressed', String(state.prefs.layout === 'split'));
    el.layoutUnifiedBtn.setAttribute('aria-pressed', String(state.prefs.layout === 'unified'));

    // Filter pills & sort
    el.filterButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === state.prefs.filter));
    });
    el.sortSelect.value = state.prefs.sort;

    // Render board
    const isSplit = state.prefs.workspace === 'all' && state.prefs.layout === 'split';
    el.boardContainer.classList.toggle('is-split', isSplit);

    if (isSplit) {
      const corpTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'corporate'));
      const privTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'private'));

      el.boardContainer.innerHTML =
        renderPanel({
          panelKey: 'corporate',
          title: 'Corporate',
          badgeText: 'Work',
          badgeClass: 'panel-badge-corp',
          tasks: corpTasks,
          showWorkspaceBadge: false,
          emptyTitle: 'Corporate desk is clear',
          emptyDesc: 'Add a deliverable, stakeholder follow-up, or adjust filters.',
        }) +
        renderPanel({
          panelKey: 'private',
          title: 'Private',
          badgeText: 'Personal',
          badgeClass: 'panel-badge-priv',
          tasks: privTasks,
          showWorkspaceBadge: false,
          emptyTitle: 'No private tasks matching this view',
          emptyDesc: 'Keep health, family, and personal errands separated from work.',
        });
    } else if (state.prefs.workspace === 'corporate') {
      const corpTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'corporate'));
      el.boardContainer.innerHTML = renderPanel({
        panelKey: 'corporate',
        title: 'Corporate Workspace',
        badgeText: 'Work',
        badgeClass: 'panel-badge-corp',
        tasks: corpTasks,
        showWorkspaceBadge: false,
        emptyTitle: 'No corporate tasks here',
        emptyDesc: 'Use the bar above to capture your next work deliverable.',
      });
    } else if (state.prefs.workspace === 'private') {
      const privTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'private'));
      el.boardContainer.innerHTML = renderPanel({
        panelKey: 'private',
        title: 'Private Workspace',
        badgeText: 'Personal',
        badgeClass: 'panel-badge-priv',
        tasks: privTasks,
        showWorkspaceBadge: false,
        emptyTitle: 'No private tasks here',
        emptyDesc: 'Add personal reminders, errands, or life admin tasks above.',
      });
    } else {
      const allTasks = filterAndSortTasks(state.tasks);
      el.boardContainer.innerHTML = renderPanel({
        panelKey: 'unified',
        title: 'All Tasks (Unified)',
        badgeText: '',
        badgeClass: '',
        tasks: allTasks,
        showWorkspaceBadge: true,
        emptyTitle: 'Nothing matches your current filter',
        emptyDesc: 'Try switching filters or adding a new task above.',
      });
    }
  }

  // Task Mutations
  function addTask(e) {
    e.preventDefault();
    const title = el.newTaskTitle.value.trim();
    if (!title) return;

    const newTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      notes: '',
      workspace: state.prefs.composerWorkspace,
      priority: el.newTaskPriority.value,
      due: el.newTaskDue.value || '',
      category: el.newTaskCategory.value.trim(),
      pinned: false,
      completed: false,
      createdAt: Date.now(),
    };

    state.tasks.unshift(newTask);
    saveTasks();

    // If user is currently viewing only completed tasks, flip back to active so they see the new task
    if (state.prefs.filter === 'completed') {
      state.prefs.filter = 'active';
      savePrefs();
    }

    el.newTaskTitle.value = '';
    el.newTaskCategory.value = '';
    el.newTaskPriority.value = 'normal';
    render();
    showToast(`Added to ${newTask.workspace === 'corporate' ? 'Corporate' : 'Private'}`);
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    saveTasks();
    render();
  }

  function togglePin(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.pinned = !task.pinned;
    saveTasks();
    render();
  }

  function deleteTask(id) {
    const idx = state.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const [removed] = state.tasks.splice(idx, 1);
    state.lastDeleted = { task: removed, index: idx };
    saveTasks();
    render();
    showToast('Task deleted', 'Undo', () => {
      if (!state.lastDeleted) return;
      state.tasks.splice(state.lastDeleted.index, 0, state.lastDeleted.task);
      state.lastDeleted = null;
      saveTasks();
      render();
    });
  }

  function openEditModal(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    if (state.prefs.privacyMode && task.workspace === 'private') {
      showToast('Disable Screen-Share Safe mode to edit private tasks');
      return;
    }

    el.editTaskId.value = task.id;
    el.editTaskTitle.value = task.title;
    el.editTaskNotes.value = task.notes || '';
    el.editTaskWorkspace.value = task.workspace;
    el.editTaskPriority.value = task.priority;
    el.editTaskDue.value = task.due || '';
    el.editTaskCategory.value = task.category || '';

    el.editModalBackdrop.classList.add('is-open');
    setTimeout(() => el.editTaskTitle.focus(), 40);
  }

  function closeEditModal() {
    el.editModalBackdrop.classList.remove('is-open');
  }

  function saveEditModal(e) {
    e.preventDefault();
    const id = el.editTaskId.value;
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    const title = el.editTaskTitle.value.trim();
    if (!title) return;

    task.title = title;
    task.notes = el.editTaskNotes.value.trim();
    task.workspace = el.editTaskWorkspace.value;
    task.priority = el.editTaskPriority.value;
    task.due = el.editTaskDue.value || '';
    task.category = el.editTaskCategory.value.trim();

    saveTasks();
    closeEditModal();
    render();
    showToast('Task updated');
  }

  function clearCompleted() {
    const completed = state.tasks.filter((t) => t.completed);
    if (completed.length === 0) {
      showToast('No completed tasks to clear');
      return;
    }
    const previous = [...state.tasks];
    state.tasks = state.tasks.filter((t) => !t.completed);
    saveTasks();
    render();
    showToast(`Cleared ${completed.length} completed task${completed.length === 1 ? '' : 's'}`, 'Undo', () => {
      state.tasks = previous;
      saveTasks();
      render();
    });
  }

  function exportBackup() {
    const payload = {
      app: 'Cadence',
      exportedAt: new Date().toISOString(),
      tasks: state.tasks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-tasks-${getTodayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup exported as JSON');
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incoming = Array.isArray(parsed) ? parsed : parsed.tasks;
        if (!Array.isArray(incoming)) throw new Error('Invalid format');
        const cleaned = incoming
          .filter((t) => t && typeof t.title === 'string' && t.title.trim())
          .map((t, idx) => ({
            id: typeof t.id === 'string' ? t.id : `imp-${Date.now()}-${idx}`,
            title: t.title.trim(),
            notes: typeof t.notes === 'string' ? t.notes : '',
            workspace: t.workspace === 'private' ? 'private' : 'corporate',
            priority: ['urgent', 'high', 'normal'].includes(t.priority) ? t.priority : 'normal',
            due: typeof t.due === 'string' ? t.due : '',
            category: typeof t.category === 'string' ? t.category : '',
            pinned: Boolean(t.pinned),
            completed: Boolean(t.completed),
            createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now() - idx,
          }));
        state.tasks = cleaned;
        saveTasks();
        render();
        showToast(`Imported ${cleaned.length} tasks`);
      } catch {
        showToast('Could not import file — invalid JSON backup');
      }
    };
    reader.readAsText(file);
  }

  // Event Binding
  function bindEvents() {
    el.composerForm.addEventListener('submit', addTask);

    el.composerWsButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        syncComposerWorkspace(btn.dataset.choice);
        savePrefs();
      });
    });

    el.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const ws = btn.dataset.workspace;
        state.prefs.workspace = ws;
        if (ws === 'corporate' || ws === 'private') {
          syncComposerWorkspace(ws);
        }
        savePrefs();
        render();
      });
    });

    el.layoutSplitBtn.addEventListener('click', () => {
      state.prefs.layout = 'split';
      savePrefs();
      render();
    });

    el.layoutUnifiedBtn.addEventListener('click', () => {
      state.prefs.layout = 'unified';
      savePrefs();
      render();
    });

    el.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs.filter = btn.dataset.filter;
        savePrefs();
        render();
      });
    });

    el.searchInput.addEventListener('input', (e) => {
      state.search = e.target.value;
      render();
    });

    el.sortSelect.addEventListener('change', (e) => {
      state.prefs.sort = e.target.value;
      savePrefs();
      render();
    });

    el.privacyToggleBtn.addEventListener('click', () => {
      state.prefs.privacyMode = !state.prefs.privacyMode;
      savePrefs();
      applyPrivacyMode();
      render();
    });

    el.privacyDisableBtn.addEventListener('click', () => {
      state.prefs.privacyMode = false;
      savePrefs();
      applyPrivacyMode();
      render();
    });

    el.themeToggleBtn.addEventListener('click', () => {
      state.prefs.theme = state.prefs.theme === 'dark' ? 'light' : 'dark';
      savePrefs();
      applyTheme();
    });

    // Delegated Task Board Actions
    el.boardContainer.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;

      if (action === 'disable-privacy') {
        state.prefs.privacyMode = false;
        savePrefs();
        applyPrivacyMode();
        render();
        return;
      }

      const row = target.closest('.task-item');
      if (!row) return;
      const id = row.dataset.id;

      if (action === 'toggle') toggleTask(id);
      else if (action === 'pin') togglePin(id);
      else if (action === 'delete') deleteTask(id);
      else if (action === 'edit') openEditModal(id);
    });

    el.boardContainer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const body = e.target.closest('.task-body[data-action="edit"]');
        if (body) {
          e.preventDefault();
          const row = body.closest('.task-item');
          if (row) openEditModal(row.dataset.id);
        }
      }
    });

    // Modal Events
    el.editTaskForm.addEventListener('submit', saveEditModal);
    el.closeModalBtn.addEventListener('click', closeEditModal);
    el.cancelModalBtn.addEventListener('click', closeEditModal);
    el.deleteModalTaskBtn.addEventListener('click', () => {
      const id = el.editTaskId.value;
      closeEditModal();
      deleteTask(id);
    });
    el.editModalBackdrop.addEventListener('click', (e) => {
      if (e.target === el.editModalBackdrop) closeEditModal();
    });

    // Footer Utility Actions
    el.clearCompletedBtn.addEventListener('click', clearCompleted);
    el.exportJsonBtn.addEventListener('click', exportBackup);
    el.importJsonBtn.addEventListener('click', () => el.importFileInput.click());
    el.importFileInput.addEventListener('change', (e) => {
      importBackup(e.target.files[0]);
      e.target.value = '';
    });

    // Global Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape' && el.editModalBackdrop.classList.contains('is-open')) {
        closeEditModal();
        return;
      }

      if (e.shiftKey && e.key.toLowerCase() === 'p' && !isTyping) {
        e.preventDefault();
        state.prefs.privacyMode = !state.prefs.privacyMode;
        savePrefs();
        applyPrivacyMode();
        render();
        return;
      }

      if (!isTyping && e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        el.newTaskTitle.focus();
      } else if (!isTyping && e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        el.searchInput.focus();
      }
    });
  }

  // Initialize
  function init() {
    el.todayDateLabel.textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    el.newTaskDue.value = getTodayIso();
    applyTheme();
    applyPrivacyMode();
    syncComposerWorkspace(state.prefs.composerWorkspace);
    bindEvents();
    render();
  }

  init();
})();
