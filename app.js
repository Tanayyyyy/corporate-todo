/* ==========================================================================
   Cadence — Corporate & Private Task Workspace
   Client-side state, persistence, work notifications, reminders, privacy shield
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

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toLocalDateIso(dt) {
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function toLocalTimeStr(dt) {
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  }

  function getTodayIso() {
    return toLocalDateIso(new Date());
  }

  function getOffsetIso(days) {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    return toLocalDateIso(dt);
  }

  function buildReminderIso(dateStr, timeStr) {
    if (!timeStr) return '';
    const d = dateStr || getTodayIso();
    return `${d}T${timeStr}`;
  }

  function parseReminderMs(reminderAt) {
    if (!reminderAt || typeof reminderAt !== 'string') return NaN;
    const match = reminderAt.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!match) return NaN;
    const dt = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      0,
      0
    );
    return dt.getTime();
  }

  function splitReminderIso(reminderAt) {
    if (!reminderAt || !reminderAt.includes('T')) return { date: '', time: '' };
    const [date, timeRaw] = reminderAt.split('T');
    return { date, time: (timeRaw || '').slice(0, 5) };
  }

  function getUpcomingSampleReminder(hoursAhead) {
    const dt = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
    dt.setMinutes(Math.ceil(dt.getMinutes() / 15) * 15, 0, 0);
    return `${toLocalDateIso(dt)}T${toLocalTimeStr(dt)}`;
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
        reminderAt: getUpcomingSampleReminder(2),
        notifiedAt: null,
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
        reminderAt: '',
        notifiedAt: null,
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
        reminderAt: `${tomorrow}T09:30`,
        notifiedAt: null,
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
        reminderAt: '',
        notifiedAt: null,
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
        reminderAt: '',
        notifiedAt: null,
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
        reminderAt: '',
        notifiedAt: null,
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
        reminderAt: '',
        notifiedAt: null,
        category: 'Family',
        pinned: false,
        completed: false,
        createdAt: now - 100000,
      },
    ];
  }

  function normalizeTask(t, idx = 0) {
    return {
      id: typeof t.id === 'string' ? t.id : `task-${Date.now()}-${idx}`,
      title: String(t.title || '').trim(),
      notes: typeof t.notes === 'string' ? t.notes : '',
      workspace: t.workspace === 'private' ? 'private' : 'corporate',
      priority: ['urgent', 'high', 'normal'].includes(t.priority) ? t.priority : 'normal',
      due: typeof t.due === 'string' ? t.due : '',
      reminderAt: typeof t.reminderAt === 'string' ? t.reminderAt : '',
      notifiedAt: typeof t.notifiedAt === 'string' ? t.notifiedAt : null,
      category: typeof t.category === 'string' ? t.category : '',
      pinned: Boolean(t.pinned),
      completed: Boolean(t.completed),
      createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now() - idx,
    };
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedTasks();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(normalizeTask) : createSeedTasks();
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
      notifScope: 'corporate', // 'corporate' | 'all'
      notifSound: true,
      notifMaskPrivate: true,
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
    activeAlertIds: [],
  };

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
    } catch {
      // Ignore quota errors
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
    alertsBtn: document.getElementById('alertsBtn'),
    alertsBadge: document.getElementById('alertsBadge'),
    privacyToggleBtn: document.getElementById('privacyToggleBtn'),
    privacyToggleLabel: document.getElementById('privacyToggleLabel'),
    privacyDisableBtn: document.getElementById('privacyDisableBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeIconSun: document.getElementById('themeIconSun'),
    themeIconMoon: document.getElementById('themeIconMoon'),
    reminderAlertStack: document.getElementById('reminderAlertStack'),

    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    countAll: document.getElementById('countAll'),
    countCorporate: document.getElementById('countCorporate'),
    countPrivate: document.getElementById('countPrivate'),
    progressFill: document.getElementById('progressFill'),
    progressMeta: document.getElementById('progressMeta'),

    layoutToggleGroup: document.getElementById('layoutToggleGroup'),
    layoutSplitBtn: document.getElementById('layoutSplitBtn'),
    layoutUnifiedBtn: document.getElementById('layoutUnifiedBtn'),

    filterToggleBtn: document.getElementById('filterToggleBtn'),
    filterDrawer: document.getElementById('filterDrawer'),
    filterActiveDot: document.getElementById('filterActiveDot'),
    activeFilterChip: document.getElementById('activeFilterChip'),
    activeFilterChipLabel: document.getElementById('activeFilterChipLabel'),

    composerCard: document.getElementById('composerCard'),
    composerForm: document.getElementById('taskComposerForm'),
    composerOptionsBtn: document.getElementById('composerOptionsBtn'),
    newTaskTitle: document.getElementById('newTaskTitle'),
    composerWsButtons: Array.from(document.querySelectorAll('.ws-choice')),
    newTaskPriority: document.getElementById('newTaskPriority'),
    newTaskDue: document.getElementById('newTaskDue'),
    newTaskReminderTime: document.getElementById('newTaskReminderTime'),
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
    editTaskReminderTime: document.getElementById('editTaskReminderTime'),
    editTaskCategory: document.getElementById('editTaskCategory'),
    presetChips: Array.from(document.querySelectorAll('.preset-chip')),
    modalCalendarBtn: document.getElementById('modalCalendarBtn'),
    modalWhatsappBtn: document.getElementById('modalWhatsappBtn'),

    alertsModalBackdrop: document.getElementById('alertsModalBackdrop'),
    closeAlertsModalBtn: document.getElementById('closeAlertsModalBtn'),
    notifStatusBadge: document.getElementById('notifStatusBadge'),
    enableNotifBtn: document.getElementById('enableNotifBtn'),
    testNotifBtn: document.getElementById('testNotifBtn'),
    notifScopeSelect: document.getElementById('notifScopeSelect'),
    notifSoundToggle: document.getElementById('notifSoundToggle'),
    notifMaskPrivateToggle: document.getElementById('notifMaskPrivateToggle'),
    upcomingRemindersCount: document.getElementById('upcomingRemindersCount'),
    upcomingRemindersList: document.getElementById('upcomingRemindersList'),
    exportAllIcsBtn: document.getElementById('exportAllIcsBtn'),
    whatsappWorkBriefBtn: document.getElementById('whatsappWorkBriefBtn'),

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

  function formatReminderLabel(reminderAt, isCompleted) {
    const ms = parseReminderMs(reminderAt);
    if (Number.isNaN(ms)) return null;
    const dt = new Date(ms);
    const dateIso = toLocalDateIso(dt);
    const today = getTodayIso();
    const tomorrow = getOffsetIso(1);
    const timeLabel = dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

    let prefix = '';
    if (dateIso === today) prefix = '';
    else if (dateIso === tomorrow) prefix = 'Tmrw · ';
    else prefix = `${dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · `;

    const isDueNow = !isCompleted && ms <= Date.now();
    return {
      text: `${prefix}${timeLabel}`,
      isDueNow,
    };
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

  // Gentle synthesized chime via Web Audio API (no external audio files)
  function playAlertChime() {
    if (!state.prefs.notifSound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [587.33, 880.0]; // D5 -> A5 calm executive chime
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.45);
      });
    } catch {
      // AudioContext may be blocked before user interaction
    }
  }

  function getNotificationPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  }

  function shouldNotifyTask(task) {
    if (!task || task.completed || !task.reminderAt) return false;
    if (state.prefs.notifScope === 'corporate' && task.workspace !== 'corporate') return false;
    return true;
  }

  function sendBrowserNotification(title, body, tag) {
    if (getNotificationPermission() !== 'granted') return false;
    try {
      const n = new window.Notification(title, {
        body,
        tag: tag || `cadence-${Date.now()}`,
        requireInteraction: false,
      });
      n.onclick = () => {
        window.focus();
        n.close();
      };
      return true;
    } catch {
      return false;
    }
  }

  function dispatchReminderAlert(task, isTest = false) {
    const isPrivate = task.workspace === 'private';
    const maskPrivate = isPrivate && (state.prefs.notifMaskPrivate || state.prefs.privacyMode);

    const notifTitle = isPrivate
      ? 'Cadence · Private Reminder'
      : `Cadence · Work Reminder${task.priority === 'urgent' ? ' (P1 Urgent)' : ''}`;
    const notifBody = maskPrivate
      ? 'You have a private reminder due now.'
      : task.notes
      ? `${task.title} — ${task.notes}`
      : task.title;

    sendBrowserNotification(notifTitle, notifBody, isTest ? 'cadence-test' : `cadence-${task.id}`);
    playAlertChime();

    if (!isTest && !state.activeAlertIds.includes(task.id)) {
      state.activeAlertIds.unshift(task.id);
    }
  }

  function checkDueReminders() {
    const now = Date.now();
    let changed = false;

    for (const task of state.tasks) {
      if (!shouldNotifyTask(task)) continue;
      const ms = parseReminderMs(task.reminderAt);
      if (Number.isNaN(ms)) continue;

      if (ms <= now && task.notifiedAt !== task.reminderAt) {
        task.notifiedAt = task.reminderAt;
        dispatchReminderAlert(task, false);
        changed = true;
      }
    }

    if (changed) {
      saveTasks();
      render();
    }
  }

  function snoozeReminder(taskId, minutes) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    const nextDt = new Date(Date.now() + minutes * 60 * 1000);
    task.reminderAt = `${toLocalDateIso(nextDt)}T${toLocalTimeStr(nextDt)}`;
    task.notifiedAt = null;
    if (!task.due) task.due = toLocalDateIso(nextDt);
    state.activeAlertIds = state.activeAlertIds.filter((id) => id !== taskId);
    saveTasks();
    render();
    showToast(`Snoozed for ${minutes >= 60 ? `${minutes / 60} hour` : `${minutes} mins`}`);
  }

  function dismissAlert(taskId) {
    state.activeAlertIds = state.activeAlertIds.filter((id) => id !== taskId);
    renderAlertStack();
  }

  function renderAlertStack() {
    const alertTasks = state.activeAlertIds
      .map((id) => state.tasks.find((t) => t.id === id))
      .filter((t) => t && !t.completed);

    if (alertTasks.length === 0) {
      el.reminderAlertStack.innerHTML = '';
      return;
    }

    el.reminderAlertStack.innerHTML = alertTasks
      .map((task) => {
        const isPriv = task.workspace === 'private';
        const masked = isPriv && state.prefs.privacyMode;
        const displayTitle = masked ? 'Private reminder due (Screen-Share Safe)' : task.title;

        return `
          <div class="reminder-alert-card ${isPriv ? 'is-private' : ''}" data-alert-id="${escapeHtml(task.id)}">
            <div class="reminder-alert-main">
              <div class="reminder-bell-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              </div>
              <div class="reminder-alert-copy">
                <div class="reminder-alert-kicker">${isPriv ? 'Private Reminder' : 'Corporate Work Reminder'}</div>
                <p class="reminder-alert-title">${escapeHtml(displayTitle)}</p>
              </div>
            </div>
            <div class="reminder-alert-actions">
              <button type="button" class="btn-subtle btn-compact" data-alert-action="snooze15">Snooze 15m</button>
              <button type="button" class="btn-subtle btn-compact" data-alert-action="snooze60">Snooze 1h</button>
              <button type="button" class="btn-primary btn-compact" data-alert-action="done">Mark Done</button>
              <button type="button" class="row-icon-btn" data-alert-action="dismiss" aria-label="Dismiss reminder">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Calendar (.ics) export with native VALARM for iPad / macOS / Outlook
  function formatIcsLocalDate(dt) {
    return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
  }

  function escapeIcsText(str) {
    return String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }

  function buildIcsForTasks(tasks) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const events = tasks.map((task) => {
      let startDt;
      const remMs = parseReminderMs(task.reminderAt);
      if (!Number.isNaN(remMs)) {
        startDt = new Date(remMs);
      } else if (task.due) {
        const [y, m, d] = task.due.split('-').map(Number);
        startDt = new Date(y, m - 1, d, 9, 0, 0);
      } else {
        startDt = new Date(Date.now() + 30 * 60 * 1000);
      }
      const endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
      const wsLabel = task.workspace === 'corporate' ? '[Work]' : '[Private]';
      const summary = `${wsLabel} ${task.title}`;
      const desc = [
        task.notes || '',
        `Priority: ${PRIORITY_LABELS[task.priority] || 'P3 · Normal'}`,
        task.category ? `Tag: ${task.category}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return [
        'BEGIN:VEVENT',
        `UID:${task.id}@cadence.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${formatIcsLocalDate(startDt)}`,
        `DTEND:${formatIcsLocalDate(endDt)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(summary)}`,
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    });

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Cadence//Corporate & Private Tasks//EN',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  }

  function downloadIcsFile(icsContent, filename) {
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportTaskToCalendar(task) {
    if (!task) return;
    const ics = buildIcsForTasks([task]);
    const slug = task.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'reminder';
    downloadIcsFile(ics, `cadence-${slug}.ics`);
    showToast('Calendar alarm (.ics) downloaded');
  }

  function exportScheduledWorkToCalendar() {
    const targets = state.tasks.filter(
      (t) =>
        !t.completed &&
        t.reminderAt &&
        (state.prefs.notifScope === 'all' || t.workspace === 'corporate')
    );
    if (targets.length === 0) {
      showToast('No scheduled reminders to export');
      return;
    }
    downloadIcsFile(buildIcsForTasks(targets), `cadence-reminders-${getTodayIso()}.ics`);
    showToast(`Exported ${targets.length} reminder${targets.length === 1 ? '' : 's'} to Calendar (.ics)`);
  }

  function openWhatsappText(text) {
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function shareTaskToWhatsapp(task) {
    if (!task) return;
    const rem = formatReminderLabel(task.reminderAt, task.completed);
    const lines = [
      `*${task.workspace === 'corporate' ? 'Work' : 'Private'} Reminder*`,
      `• ${task.title}`,
      task.due ? `Due: ${task.due}${rem ? ` at ${rem.text}` : ''}` : rem ? `Remind: ${rem.text}` : '',
      task.notes ? `Notes: ${task.notes}` : '',
    ].filter(Boolean);
    openWhatsappText(lines.join('\n'));
  }

  function shareWorkBriefToWhatsapp() {
    const corpActive = filterAndSortTasks(
      state.tasks.filter((t) => t.workspace === 'corporate' && !t.completed)
    );
    if (corpActive.length === 0) {
      showToast('No active corporate tasks to share');
      return;
    }
    const header = `*Corporate Work Brief (${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})*`;
    const items = corpActive.slice(0, 12).map((t, i) => {
      const rem = formatReminderLabel(t.reminderAt, t.completed);
      const prio = t.priority === 'urgent' ? '[P1] ' : t.priority === 'high' ? '[P2] ' : '';
      return `${i + 1}. ${prio}${t.title}${rem ? ` (Remind: ${rem.text})` : ''}`;
    });
    openWhatsappText([header, '', ...items].join('\n'));
  }

  function updateAlertsUI() {
    const perm = getNotificationPermission();
    const scheduledCount = state.tasks.filter(
      (t) =>
        !t.completed &&
        t.reminderAt &&
        (state.prefs.notifScope === 'all' || t.workspace === 'corporate')
    ).length;

    if (scheduledCount > 0) {
      el.alertsBadge.textContent = String(scheduledCount);
      el.alertsBadge.style.display = 'inline-block';
    } else {
      el.alertsBadge.style.display = 'none';
    }
    el.alertsBtn.classList.toggle('has-live-alerts', perm === 'granted' && scheduledCount > 0);

    // Status pill inside Alerts Modal
    el.notifStatusBadge.classList.remove('is-granted', 'is-denied');
    if (perm === 'granted') {
      el.notifStatusBadge.textContent = 'Enabled';
      el.notifStatusBadge.classList.add('is-granted');
      el.enableNotifBtn.textContent = 'Notifications Enabled';
      el.enableNotifBtn.disabled = true;
    } else if (perm === 'denied') {
      el.notifStatusBadge.textContent = 'Blocked in Browser Settings';
      el.notifStatusBadge.classList.add('is-denied');
      el.enableNotifBtn.textContent = 'Blocked';
      el.enableNotifBtn.disabled = true;
    } else if (perm === 'unsupported') {
      el.notifStatusBadge.textContent = 'Use Add to Home Screen / Calendar (.ics)';
      el.enableNotifBtn.textContent = 'Not Supported Here';
      el.enableNotifBtn.disabled = true;
    } else {
      el.notifStatusBadge.textContent = 'Not Enabled Yet';
      el.enableNotifBtn.textContent = 'Enable Notifications';
      el.enableNotifBtn.disabled = false;
    }

    el.notifScopeSelect.value = state.prefs.notifScope;
    el.notifSoundToggle.checked = Boolean(state.prefs.notifSound);
    el.notifMaskPrivateToggle.checked = Boolean(state.prefs.notifMaskPrivate);

    // Render Upcoming Reminders list in Alerts Modal
    const upcoming = state.tasks
      .filter((t) => !t.completed && t.reminderAt)
      .sort((a, b) => (parseReminderMs(a.reminderAt) || 0) - (parseReminderMs(b.reminderAt) || 0));

    el.upcomingRemindersCount.textContent = `${upcoming.length} scheduled`;

    if (upcoming.length === 0) {
      el.upcomingRemindersList.innerHTML =
        '<li class="upcoming-empty">No reminders set yet. Pick a reminder time when adding or editing a task.</li>';
    } else {
      el.upcomingRemindersList.innerHTML = upcoming
        .map((t) => {
          const info = formatReminderLabel(t.reminderAt, t.completed);
          const masked = t.workspace === 'private' && state.prefs.privacyMode;
          const wsTag = t.workspace === 'corporate' ? 'Work' : 'Private';
          const title = masked ? 'Private reminder (shielded)' : t.title;
          return `
            <li class="upcoming-item">
              <span class="upcoming-item-title">
                <span class="meta-tag ${t.workspace === 'corporate' ? 'meta-ws-corp' : 'meta-ws-priv'}" style="margin-right:6px">${wsTag}</span>${escapeHtml(title)}
              </span>
              <span class="upcoming-item-time">${info ? escapeHtml(info.text) : ''}</span>
            </li>
          `;
        })
        .join('');
    }
  }

  async function requestNotificationPermission() {
    if (!('Notification' in window)) {
      showToast('Browser notifications unavailable — use Add to Home Screen or Calendar (.ics)');
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      updateAlertsUI();
      if (result === 'granted') {
        showToast('Work notifications enabled');
        sendBrowserNotification(
          'Cadence · Notifications Active',
          state.prefs.notifScope === 'corporate'
            ? 'You will receive alerts for scheduled Corporate work reminders.'
            : 'You will receive alerts for Corporate & Private reminders.',
          'cadence-welcome'
        );
      } else if (result === 'denied') {
        showToast('Notifications blocked — allow them in browser site settings');
      }
    } catch {
      showToast('Could not request notification permission');
    }
  }

  function applyTheme() {
    const isDark = state.prefs.theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    el.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    el.themeIconSun.style.display = isDark ? 'block' : 'none';
    el.themeIconMoon.style.display = isDark ? 'none' : 'block';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#101215' : '#f7f6f2');
    }
  }

  function applyPrivacyMode() {
    const on = Boolean(state.prefs.privacyMode);
    document.body.classList.toggle('privacy-mode', on);
    el.privacyToggleBtn.setAttribute('aria-pressed', String(on));
    el.privacyToggleLabel.textContent = on ? 'Private Shielded' : 'Safe Mode';
  }

  function syncComposerWorkspace(ws) {
    state.prefs.composerWorkspace = ws;
    el.composerWsButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.choice === ws));
    });
    el.newTaskTitle.placeholder =
      ws === 'corporate' ? 'Add a corporate task...' : 'Add a private task...';
  }

  function setComposerExpanded(expanded) {
    el.composerCard.classList.toggle('is-expanded', expanded);
    el.composerOptionsBtn.setAttribute('aria-expanded', String(expanded));
  }

  function setFilterDrawerOpen(open) {
    el.filterDrawer.classList.toggle('is-open', open);
    el.filterToggleBtn.setAttribute('aria-expanded', String(open));
  }

  function filterAndSortTasks(tasks) {
    const today = getTodayIso();
    const query = state.search.trim().toLowerCase();

    const filtered = tasks.filter((t) => {
      if (state.prefs.filter === 'active' && t.completed) return false;
      if (state.prefs.filter === 'completed' && !t.completed) return false;
      if (state.prefs.filter === 'today' && (t.completed || t.due !== today)) return false;
      if (state.prefs.filter === 'reminders' && (t.completed || !t.reminderAt)) return false;
      if (
        state.prefs.filter === 'priority' &&
        (t.completed || (t.priority !== 'urgent' && t.priority !== 'high'))
      ) {
        return false;
      }

      if (query) {
        if (state.prefs.privacyMode && t.workspace === 'private') return false;
        const hay = `${t.title} ${t.notes || ''} ${t.category || ''}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

      if (state.prefs.filter === 'reminders') {
        return (parseReminderMs(a.reminderAt) || Infinity) - (parseReminderMs(b.reminderAt) || Infinity);
      }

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
    const remInfo = formatReminderLabel(task.reminderAt, task.completed);

    const metaParts = [];

    if (showWorkspaceBadge) {
      metaParts.push(
        `<span class="meta-inline-ws ${task.workspace === 'corporate' ? 'is-corp' : 'is-priv'}">
           <span class="tab-dot ${task.workspace === 'corporate' ? 'tab-dot-corp' : 'tab-dot-priv'}" aria-hidden="true"></span>
           ${task.workspace === 'corporate' ? 'Corporate' : 'Private'}
         </span>`
      );
    }

    if (task.priority === 'urgent' || task.priority === 'high') {
      metaParts.push(
        `<span class="meta-inline-prio ${task.priority === 'urgent' ? 'is-urgent' : 'is-high'}">
           <span class="meta-prio-dot" aria-hidden="true"></span>
           ${task.priority === 'urgent' ? 'Urgent' : 'High'}
         </span>`
      );
    }

    if (remInfo) {
      metaParts.push(
        `<span class="meta-reminder ${remInfo.isDueNow ? 'is-due-now' : ''}" title="Scheduled reminder">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
             <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
             <path d="M13.73 21a2 2 0 0 1-3.46 0" />
           </svg>
           ${escapeHtml(remInfo.text)}
         </span>`
      );
    }

    if (dueInfo) {
      metaParts.push(`<span class="meta-due ${dueInfo.cls}">${escapeHtml(dueInfo.text)}</span>`);
    }

    if (task.category) {
      metaParts.push(`<span class="meta-inline-tag">#${escapeHtml(task.category)}</span>`);
    }

    const metaHtml = metaParts.length > 0 ? `<div class="task-meta">${metaParts.join('')}</div>` : '';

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
          ${metaHtml}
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

  function renderPanel({ panelKey, title, dotClass, tasks, showWorkspaceBadge, emptyTitle, emptyDesc }) {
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
            ${dotClass ? `<span class="panel-dot ${dotClass}" aria-hidden="true"></span>` : ''}
            <h2 class="panel-heading">${escapeHtml(title)}</h2>
          </div>
          <span class="panel-count">${tasks.length}</span>
        </header>
        <div class="panel-body-masked">
          ${shieldHtml}
          ${listHtml}
        </div>
      </article>
    `;
  }

  function getActiveFilterChipText() {
    const labels = {
      today: 'Due Today',
      reminders: 'Reminders',
      priority: 'P1 & P2',
      completed: 'Completed',
      all: 'Everything',
    };
    const parts = [];
    if (state.prefs.filter !== 'active') {
      parts.push(labels[state.prefs.filter] || state.prefs.filter);
    }
    const q = state.search.trim();
    if (q) {
      parts.push(`"${q.length > 16 ? `${q.slice(0, 15)}…` : q}"`);
    }
    return parts.join(' · ');
  }

  function render() {
    const corpActive = state.tasks.filter((t) => t.workspace === 'corporate' && !t.completed).length;
    const privActive = state.tasks.filter((t) => t.workspace === 'private' && !t.completed).length;
    el.countAll.textContent = String(corpActive + privActive);
    el.countCorporate.textContent = String(corpActive);
    el.countPrivate.textContent = String(privActive);

    el.tabButtons.forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.workspace === state.prefs.workspace));
    });

    const scopedTasks =
      state.prefs.workspace === 'all'
        ? state.tasks
        : state.tasks.filter((t) => t.workspace === state.prefs.workspace);
    const doneCount = scopedTasks.filter((t) => t.completed).length;
    const totalCount = scopedTasks.length;
    const pct = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);
    el.progressFill.style.width = `${pct}%`;
    el.progressMeta.textContent = `${doneCount}/${totalCount}`;

    const showLayoutToggle = state.prefs.workspace === 'all';
    el.layoutToggleGroup.style.visibility = showLayoutToggle ? 'visible' : 'hidden';
    el.layoutSplitBtn.setAttribute('aria-pressed', String(state.prefs.layout === 'split'));
    el.layoutUnifiedBtn.setAttribute('aria-pressed', String(state.prefs.layout === 'unified'));

    el.filterButtons.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === state.prefs.filter));
    });
    el.sortSelect.value = state.prefs.sort;

    const filterSummary = getActiveFilterChipText();
    const hasCustomFilter = Boolean(filterSummary);
    el.filterActiveDot.style.display = hasCustomFilter ? 'inline-block' : 'none';
    if (hasCustomFilter) {
      el.activeFilterChipLabel.textContent = filterSummary;
      el.activeFilterChip.style.display = 'inline-flex';
    } else {
      el.activeFilterChip.style.display = 'none';
    }

    const isSplit = state.prefs.workspace === 'all' && state.prefs.layout === 'split';
    el.boardContainer.classList.toggle('is-split', isSplit);

    if (isSplit) {
      const corpTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'corporate'));
      const privTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'private'));

      el.boardContainer.innerHTML =
        renderPanel({
          panelKey: 'corporate',
          title: 'Corporate',
          dotClass: 'panel-dot-corp',
          tasks: corpTasks,
          showWorkspaceBadge: false,
          emptyTitle: 'Corporate desk is clear',
          emptyDesc: 'Add a deliverable, stakeholder follow-up, or adjust filters.',
        }) +
        renderPanel({
          panelKey: 'private',
          title: 'Private',
          dotClass: 'panel-dot-priv',
          tasks: privTasks,
          showWorkspaceBadge: false,
          emptyTitle: 'No private tasks matching this view',
          emptyDesc: 'Keep health, family, and personal errands separated from work.',
        });
    } else if (state.prefs.workspace === 'corporate') {
      const corpTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'corporate'));
      el.boardContainer.innerHTML = renderPanel({
        panelKey: 'corporate',
        title: 'Corporate',
        dotClass: 'panel-dot-corp',
        tasks: corpTasks,
        showWorkspaceBadge: false,
        emptyTitle: 'No corporate tasks here',
        emptyDesc: 'Use the bar above to capture your next work deliverable.',
      });
    } else if (state.prefs.workspace === 'private') {
      const privTasks = filterAndSortTasks(state.tasks.filter((t) => t.workspace === 'private'));
      el.boardContainer.innerHTML = renderPanel({
        panelKey: 'private',
        title: 'Private',
        dotClass: 'panel-dot-priv',
        tasks: privTasks,
        showWorkspaceBadge: false,
        emptyTitle: 'No private tasks here',
        emptyDesc: 'Add personal reminders, errands, or life admin tasks above.',
      });
    } else {
      const allTasks = filterAndSortTasks(state.tasks);
      el.boardContainer.innerHTML = renderPanel({
        panelKey: 'unified',
        title: 'All Tasks',
        dotClass: '',
        tasks: allTasks,
        showWorkspaceBadge: true,
        emptyTitle: 'Nothing matches your current filter',
        emptyDesc: 'Try switching filters or adding a new task above.',
      });
    }

    renderAlertStack();
    updateAlertsUI();
  }

  // Task Mutations
  function addTask(e) {
    e.preventDefault();
    const title = el.newTaskTitle.value.trim();
    if (!title) return;

    const remTime = el.newTaskReminderTime.value;
    const due = el.newTaskDue.value || (remTime ? getTodayIso() : '');
    const reminderAt = buildReminderIso(due, remTime);

    const newTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      notes: '',
      workspace: state.prefs.composerWorkspace,
      priority: el.newTaskPriority.value,
      due,
      reminderAt,
      notifiedAt: null,
      category: el.newTaskCategory.value.trim(),
      pinned: false,
      completed: false,
      createdAt: Date.now(),
    };

    state.tasks.unshift(newTask);
    saveTasks();

    if (state.prefs.filter === 'completed') {
      state.prefs.filter = 'active';
      savePrefs();
    }

    el.newTaskTitle.value = '';
    el.newTaskCategory.value = '';
    el.newTaskReminderTime.value = '';
    el.newTaskPriority.value = 'normal';
    setComposerExpanded(false);
    render();

    if (reminderAt) {
      const remLabel = formatReminderLabel(reminderAt, false);
      showToast(
        `Added to ${newTask.workspace === 'corporate' ? 'Corporate' : 'Private'} · Reminder ${remLabel ? remLabel.text : ''}`,
        getNotificationPermission() === 'default' ? 'Enable Alerts' : '',
        getNotificationPermission() === 'default' ? () => openAlertsModal() : null
      );
    } else {
      showToast(`Added to ${newTask.workspace === 'corporate' ? 'Corporate' : 'Private'}`);
    }
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    if (task.completed) {
      state.activeAlertIds = state.activeAlertIds.filter((aid) => aid !== id);
    }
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
    state.activeAlertIds = state.activeAlertIds.filter((aid) => aid !== id);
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

  function syncBodyModalState() {
    const anyOpen =
      el.editModalBackdrop.classList.contains('is-open') ||
      el.alertsModalBackdrop.classList.contains('is-open');
    document.body.classList.toggle('modal-open', anyOpen);
  }

  function openEditModal(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    if (state.prefs.privacyMode && task.workspace === 'private') {
      showToast('Disable Screen-Share Safe mode to edit private tasks');
      return;
    }

    const remParts = splitReminderIso(task.reminderAt);
    el.editTaskId.value = task.id;
    el.editTaskTitle.value = task.title;
    el.editTaskNotes.value = task.notes || '';
    el.editTaskWorkspace.value = task.workspace;
    el.editTaskPriority.value = task.priority;
    el.editTaskDue.value = task.due || remParts.date || '';
    el.editTaskReminderTime.value = remParts.time || '';
    el.editTaskCategory.value = task.category || '';

    el.editModalBackdrop.classList.add('is-open');
    syncBodyModalState();
    const modalBody = el.editModalBackdrop.querySelector('.modal-body');
    if (modalBody) modalBody.scrollTop = 0;

    if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
      setTimeout(() => el.editTaskTitle.focus(), 40);
    }
  }

  function closeEditModal() {
    el.editModalBackdrop.classList.remove('is-open');
    syncBodyModalState();
  }

  function openAlertsModal() {
    updateAlertsUI();
    el.alertsModalBackdrop.classList.add('is-open');
    syncBodyModalState();
    const modalBody = el.alertsModalBackdrop.querySelector('.modal-body');
    if (modalBody) modalBody.scrollTop = 0;
  }

  function closeAlertsModal() {
    el.alertsModalBackdrop.classList.remove('is-open');
    syncBodyModalState();
  }

  function applyReminderPreset(preset) {
    if (preset === 'clear') {
      el.editTaskReminderTime.value = '';
      return;
    }
    let dt;
    if (preset === '15m') {
      dt = new Date(Date.now() + 15 * 60 * 1000);
    } else if (preset === '1h') {
      dt = new Date(Date.now() + 60 * 60 * 1000);
    } else if (preset === 'tomorrow9') {
      dt = new Date();
      dt.setDate(dt.getDate() + 1);
      dt.setHours(9, 0, 0, 0);
    }
    if (!dt) return;
    el.editTaskDue.value = toLocalDateIso(dt);
    el.editTaskReminderTime.value = toLocalTimeStr(dt);
  }

  function getDraftModalTask() {
    const id = el.editTaskId.value;
    const existing = state.tasks.find((t) => t.id === id);
    if (!existing) return null;
    const due = el.editTaskDue.value || '';
    const remTime = el.editTaskReminderTime.value || '';
    return {
      ...existing,
      title: el.editTaskTitle.value.trim() || existing.title,
      notes: el.editTaskNotes.value.trim(),
      workspace: el.editTaskWorkspace.value,
      priority: el.editTaskPriority.value,
      due,
      reminderAt: buildReminderIso(due, remTime),
      category: el.editTaskCategory.value.trim(),
    };
  }

  function saveEditModal(e) {
    e.preventDefault();
    const id = el.editTaskId.value;
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    const title = el.editTaskTitle.value.trim();
    if (!title) return;

    const remTime = el.editTaskReminderTime.value;
    const due = el.editTaskDue.value || (remTime ? getTodayIso() : '');
    const nextReminder = buildReminderIso(due, remTime);

    task.title = title;
    task.notes = el.editTaskNotes.value.trim();
    task.workspace = el.editTaskWorkspace.value;
    task.priority = el.editTaskPriority.value;
    task.due = due;
    if (task.reminderAt !== nextReminder) {
      task.reminderAt = nextReminder;
      task.notifiedAt = null;
      state.activeAlertIds = state.activeAlertIds.filter((aid) => aid !== id);
    }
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
          .map((t, idx) => normalizeTask(t, idx));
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

    el.newTaskTitle.addEventListener('focus', () => {
      setComposerExpanded(true);
    });

    el.composerOptionsBtn.addEventListener('click', () => {
      const next = !el.composerCard.classList.contains('is-expanded');
      setComposerExpanded(next);
    });

    document.addEventListener('click', (e) => {
      if (
        el.composerCard.classList.contains('is-expanded') &&
        !el.composerCard.contains(e.target) &&
        !el.newTaskTitle.value.trim() &&
        !el.newTaskReminderTime.value &&
        !el.newTaskCategory.value.trim()
      ) {
        setComposerExpanded(false);
      }
    });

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

    el.filterToggleBtn.addEventListener('click', () => {
      const next = !el.filterDrawer.classList.contains('is-open');
      setFilterDrawerOpen(next);
      if (next) {
        setTimeout(() => el.searchInput.focus(), 30);
      }
    });

    el.activeFilterChip.addEventListener('click', () => {
      state.prefs.filter = 'active';
      state.search = '';
      el.searchInput.value = '';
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

    // Work Alerts Modal Events
    el.alertsBtn.addEventListener('click', openAlertsModal);
    el.closeAlertsModalBtn.addEventListener('click', closeAlertsModal);
    el.alertsModalBackdrop.addEventListener('click', (e) => {
      if (e.target === el.alertsModalBackdrop) closeAlertsModal();
    });

    el.enableNotifBtn.addEventListener('click', requestNotificationPermission);
    el.testNotifBtn.addEventListener('click', () => {
      const sample = state.tasks.find((t) => t.workspace === 'corporate' && !t.completed) || {
        id: 'test-work',
        title: 'Sample corporate deadline reminder',
        notes: 'Notifications are working smoothly on this device.',
        workspace: 'corporate',
        priority: 'urgent',
      };
      const sentOs = sendBrowserNotification(
        'Cadence · Test Work Notification',
        sample.title,
        'cadence-test'
      );
      playAlertChime();
      if (!state.activeAlertIds.includes(sample.id) && state.tasks.some((t) => t.id === sample.id)) {
        state.activeAlertIds.unshift(sample.id);
        renderAlertStack();
      }
      showToast(
        sentOs
          ? 'Test notification sent!'
          : 'In-app test alert triggered (enable browser alerts for OS popups)'
      );
    });

    el.notifScopeSelect.addEventListener('change', (e) => {
      state.prefs.notifScope = e.target.value;
      savePrefs();
      updateAlertsUI();
      showToast(
        state.prefs.notifScope === 'corporate'
          ? 'Notifications set to Corporate work only'
          : 'Notifications set to Corporate & Private'
      );
    });

    el.notifSoundToggle.addEventListener('change', (e) => {
      state.prefs.notifSound = e.target.checked;
      savePrefs();
      if (state.prefs.notifSound) playAlertChime();
    });

    el.notifMaskPrivateToggle.addEventListener('change', (e) => {
      state.prefs.notifMaskPrivate = e.target.checked;
      savePrefs();
    });

    el.exportAllIcsBtn.addEventListener('click', exportScheduledWorkToCalendar);
    el.whatsappWorkBriefBtn.addEventListener('click', shareWorkBriefToWhatsapp);

    // Active Reminder Banner Actions
    el.reminderAlertStack.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-alert-action]');
      if (!btn) return;
      const card = btn.closest('.reminder-alert-card');
      if (!card) return;
      const id = card.dataset.alertId;
      const action = btn.dataset.alertAction;

      if (action === 'snooze15') snoozeReminder(id, 15);
      else if (action === 'snooze60') snoozeReminder(id, 60);
      else if (action === 'done') toggleTask(id);
      else if (action === 'dismiss') dismissAlert(id);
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

    // Edit Modal Events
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

    el.presetChips.forEach((chip) => {
      chip.addEventListener('click', () => applyReminderPreset(chip.dataset.preset));
    });

    el.modalCalendarBtn.addEventListener('click', () => {
      exportTaskToCalendar(getDraftModalTask());
    });

    el.modalWhatsappBtn.addEventListener('click', () => {
      shareTaskToWhatsapp(getDraftModalTask());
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

      if (e.key === 'Escape') {
        if (el.editModalBackdrop.classList.contains('is-open')) {
          closeEditModal();
          return;
        }
        if (el.alertsModalBackdrop.classList.contains('is-open')) {
          closeAlertsModal();
          return;
        }
        if (el.filterDrawer.classList.contains('is-open') && !el.searchInput.value.trim()) {
          setFilterDrawerOpen(false);
          return;
        }
        if (
          el.composerCard.classList.contains('is-expanded') &&
          !el.newTaskTitle.value.trim() &&
          !el.newTaskReminderTime.value &&
          !el.newTaskCategory.value.trim()
        ) {
          setComposerExpanded(false);
          el.newTaskTitle.blur();
        }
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
        setComposerExpanded(true);
        el.newTaskTitle.focus();
      } else if (!isTyping && e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setFilterDrawerOpen(true);
        el.searchInput.focus();
      }
    });

    // Check reminders immediately when returning to the tab
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkDueReminders();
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
    checkDueReminders();
    setInterval(checkDueReminders, 15000);
  }

  init();
})();
