/* ThekedarBolo prototype
 * Voice-first attendance and wage records for small contractors.
 * Data is stored locally in this browser using localStorage. This is a demo,
 * not a cloud payroll system. Confirm every parsed voice command before saving.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'thekedarbolo_data_v1';
  const $ = (selector) => document.querySelector(selector);
  const money = (amount) => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 2
  }).format(Number(amount) || 0);
  const todayISO = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  const dateLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric'
  });
  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function sampleData() {
    const date = todayISO();
    return {
      workers: [
        { id: 'demo-raju', name: 'Raju', rate: 100 },
        { id: 'demo-suresh', name: 'Suresh', rate: 100 },
        { id: 'demo-mahesh', name: 'Mahesh', rate: 100 }
      ],
      attendance: [
        { id: uid(), workerId: 'demo-raju', date, hours: 8 },
        { id: uid(), workerId: 'demo-suresh', date, hours: 8 },
        { id: uid(), workerId: 'demo-mahesh', date, hours: 8 }
      ],
      advances: [],
      payments: []
    };
  }

  function loadData() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return sampleData();
      const data = JSON.parse(saved);
      if (!data || !Array.isArray(data.workers) || !Array.isArray(data.attendance)) {
        throw new Error('Saved data has an unexpected format.');
      }
      data.advances = Array.isArray(data.advances) ? data.advances : [];
      data.payments = Array.isArray(data.payments) ? data.payments : [];
      return data;
    } catch (error) {
      console.error('Could not load saved records:', error);
      return sampleData();
    }
  }

  let data = loadData();
  let pendingAction = null;
  let recognition = null;
  let toastTimer = null;

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch (error) {
      console.error('Could not save records:', error);
      showToast('Could not save. Check browser storage space.');
      return false;
    }
  }

  function workerById(id) {
    return data.workers.find((worker) => worker.id === id);
  }

  function workerByName(name) {
    return data.workers.find((worker) => worker.name.toLowerCase() === name.toLowerCase());
  }

  function workerLedger(workerId, startDate = null, endDate = null) {
    const inRange = (record) => (!startDate || record.date >= startDate) && (!endDate || record.date <= endDate);
    const earned = data.attendance
      .filter((record) => record.workerId === workerId && inRange(record))
      .reduce((sum, record) => sum + Number(record.hours) * Number(workerById(workerId)?.rate || 0), 0);
    const advances = data.advances
      .filter((record) => record.workerId === workerId && inRange(record))
      .reduce((sum, record) => sum + Number(record.amount), 0);
    const payments = data.payments
      .filter((record) => record.workerId === workerId && inRange(record))
      .reduce((sum, record) => sum + Number(record.amount), 0);
    return { earned, advances, payments, balance: earned - advances - payments };
  }

  function allOutstanding() {
    return data.workers.reduce((sum, worker) => sum + workerLedger(worker.id).balance, 0);
  }

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function say(message) {
    if (!$('#speakReplies').checked || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = $('#speechLanguage').value;
    utterance.rate = 0.94;
    window.speechSynthesis.speak(utterance);
  }

  function render() {
    const selectedDate = $('#attendanceDate').value || todayISO();
    const workersToday = data.attendance.filter((record) => record.date === selectedDate);
    const todayTotal = workersToday.reduce((sum, record) => {
      const worker = workerById(record.workerId);
      return sum + (worker ? Number(record.hours) * Number(worker.rate) : 0);
    }, 0);

    $('#todayDate').textContent = dateLabel(todayISO());
    $('#workerCount').textContent = data.workers.length;
    $('#presentCount').textContent = workersToday.length;
    $('#todayWages').textContent = money(todayTotal);
    $('#outstandingTotal').textContent = money(allOutstanding());

    renderWorkers(selectedDate);
    renderAttendance(selectedDate);
    renderWeeklySummary();
    renderRecentActivity();
  }

  function renderWorkers(selectedDate) {
    const body = $('#workersTable');
    if (!data.workers.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty-cell">No workers yet. Add your first worker.</td></tr>';
      return;
    }
    body.innerHTML = data.workers.map((worker) => {
      const attendance = data.attendance.find((record) => record.workerId === worker.id && record.date === selectedDate);
      const balance = workerLedger(worker.id).balance;
      return `<tr>
        <td class="worker-cell">${escapeHTML(worker.name)}</td>
        <td class="rate-cell">${money(worker.rate)}</td>
        <td>${attendance ? `${Number(attendance.hours)} hrs` : '—'}</td>
        <td class="money-cell">${money(balance)}</td>
        <td><button class="mini-button" data-edit-worker="${worker.id}" type="button">Edit</button> <button class="mini-button danger" data-delete-worker="${worker.id}" type="button">Delete</button></td>
      </tr>`;
    }).join('');
  }

  function renderAttendance(selectedDate) {
    const records = data.attendance.filter((record) => record.date === selectedDate);
    const body = $('#attendanceTable');
    if (!records.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty-cell">No attendance recorded for this date.</td></tr>';
      return;
    }
    body.innerHTML = records.map((record) => {
      const worker = workerById(record.workerId);
      if (!worker) return '';
      const total = Number(record.hours) * Number(worker.rate);
      return `<tr><td class="worker-cell">${escapeHTML(worker.name)}</td><td>${Number(record.hours)} hrs</td><td>${money(worker.rate)}</td><td class="money-cell">${money(total)}</td><td><button class="mini-button danger" data-delete-attendance="${record.id}" type="button">Remove</button></td></tr>`;
    }).join('');
  }

  function mondayOf(iso) {
    const date = new Date(`${iso}T00:00:00`);
    const day = date.getDay();
    date.setDate(date.getDate() - ((day + 6) % 7));
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function addDays(iso, days) {
    const date = new Date(`${iso}T00:00:00`);
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function renderWeeklySummary() {
    const start = mondayOf($('#weekDate').value || todayISO());
    const end = addDays(start, 6);
    const earned = data.attendance.filter((record) => record.date >= start && record.date <= end)
      .reduce((sum, record) => sum + Number(record.hours) * Number(workerById(record.workerId)?.rate || 0), 0);
    const advances = data.advances.filter((record) => record.date >= start && record.date <= end)
      .reduce((sum, record) => sum + Number(record.amount), 0);
    const payments = data.payments.filter((record) => record.date >= start && record.date <= end)
      .reduce((sum, record) => sum + Number(record.amount), 0);
    $('#weekRange').textContent = `${dateLabel(start)} – ${dateLabel(end)}`;
    $('#weekEarned').textContent = money(earned);
    $('#weekAdvances').textContent = money(advances);
    $('#weekPayments').textContent = money(payments);
    $('#weekDue').textContent = money(earned - advances - payments);
  }

  function renderRecentActivity() {
    const items = [];
    data.attendance.forEach((record) => {
      const worker = workerById(record.workerId);
      if (worker) items.push({ date: record.date, type: 'Attendance', detail: `${worker.name} · ${record.hours} hours` });
    });
    data.advances.forEach((record) => {
      const worker = workerById(record.workerId);
      if (worker) items.push({ date: record.date, type: 'Advance', detail: `${worker.name} · ${money(record.amount)}` });
    });
    data.payments.forEach((record) => {
      const worker = workerById(record.workerId);
      if (worker) items.push({ date: record.date, type: 'Payment', detail: `${worker.name} · ${money(record.amount)}` });
    });
    items.sort((a, b) => b.date.localeCompare(a.date));
    const recent = items.slice(0, 5);
    $('#recentActivity').innerHTML = recent.length ? recent.map((item) => `
      <div class="activity-item"><span class="activity-dot"></span><div><strong>${escapeHTML(item.type)} · ${escapeHTML(item.detail)}</strong><small>${dateLabel(item.date)}</small></div></div>
    `).join('') : '<p class="empty-note">Your latest records will appear here.</p>';
  }

  function findNamesInCommand(text) {
    const lower = text.toLocaleLowerCase();
    return data.workers.filter((worker) => {
      const name = worker.name.toLocaleLowerCase();
      return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(name)}([^\\p{L}\\p{N}]|$)`, 'iu').test(lower);
    });
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function extractAmount(text) {
    const match = text.replace(/,/g, '').match(/(?:₹\s*)?(\d+(?:\.\d{1,2})?)\s*(?:rupees?|rs\.?|inr)?/i);
    return match ? Number(match[1]) : null;
  }

  function extractHours(text) {
    const patterns = [/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)(?:\b|$)/i, /(?:for|worked)\s+(\d+(?:\.\d+)?)(?:\s|$)/i];
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) return Number(match[1]);
    }
    return null;
  }

  function processCommand(rawText) {
    const text = rawText.trim();
    if (!text) return showToast('Please speak or type a command.');
    $('#transcriptText').textContent = text;
    $('#commandInput').value = '';
    hidePreview();

    const names = findNamesInCommand(text);
    const lower = text.toLowerCase();
    const isAdvance = /\b(advance|gave|give|loan)\b/i.test(lower);
    const isPayment = !isAdvance && /\b(paid|payment|pay|settle|transferred)\b/i.test(lower);
    const isBalance = /\b(owe|balance|due|how much|remaining|left)\b/i.test(lower);

    if (!names.length) {
      showPreview('Worker not found', 'I could not match a worker name. Add the worker first, or check the spelling. No record was saved.', null);
      say('I could not find that worker. Please check the name.');
      return;
    }

    if (isAdvance || isPayment) {
      const amount = extractAmount(text);
      if (!amount || amount <= 0) {
        showPreview('Amount needed', 'I found the worker but could not identify a valid rupee amount. Try: Give Raju 500 rupees advance.', null);
        return;
      }
      if (names.length !== 1) {
        showPreview('One worker at a time', 'For advances and payments, name only one worker in each command.', null);
        return;
      }
      const worker = names[0];
      pendingAction = { type: isAdvance ? 'advance' : 'payment', workerId: worker.id, amount, date: todayISO() };
      const label = isAdvance ? 'advance' : 'payment';
      showPreview(`Confirm ${label}`, `${worker.name} · ${money(amount)} · ${dateLabel(todayISO())}. Confirm to save this ${label}.`, pendingAction);
      return;
    }

    if (isBalance) {
      if (names.length !== 1) {
        showPreview('Choose one worker', 'Ask about one worker at a time, for example: How much do I owe Raju?', null);
        return;
      }
      const worker = names[0];
      const ledger = workerLedger(worker.id);
      const spoken = `${worker.name}: earned ${money(ledger.earned)}, advances ${money(ledger.advances)}, payments ${money(ledger.payments)}, balance due ${money(ledger.balance)}.`;
      showPreview(`Balance for ${worker.name}`, `Earned: ${money(ledger.earned)} · Advances: ${money(ledger.advances)} · Payments: ${money(ledger.payments)} · Balance due: ${money(ledger.balance)}`, null);
      say(spoken);
      return;
    }

    const hours = extractHours(text);
    if (hours !== null) {
      if (hours <= 0 || hours > 24) {
        showPreview('Check the hours', 'Hours must be greater than 0 and no more than 24 for one day.', null);
        return;
      }
      const entries = names.map((worker) => ({ workerId: worker.id, hours, rate: worker.rate, total: hours * worker.rate }));
      const total = entries.reduce((sum, item) => sum + item.total, 0);
      pendingAction = { type: 'attendance', entries, date: todayISO() };
      const namesText = entries.map((entry) => `${workerById(entry.workerId).name} (${entry.hours}h · ${money(entry.total)})`).join(', ');
      showPreview('Confirm attendance', `${namesText}. Total wages: ${money(total)}. Confirm to save these attendance entries.`, pendingAction);
      return;
    }

    showPreview('Command not understood', 'Try “Raju, Suresh, 8 hours today”, “How much do I owe Raju?”, “Give Raju 500 rupees advance”, or “Paid Raju 500 rupees”.', null);
  }

  function showPreview(title, message, action) {
    const box = $('#actionPreview');
    box.classList.remove('hidden');
    box.innerHTML = `<h3>${escapeHTML(title)}</h3><p>${escapeHTML(message)}</p>`;
    if (action) {
      box.insertAdjacentHTML('beforeend', '<div class="preview-actions"><button class="primary-button" id="confirmAction" type="button">Confirm and save</button><button class="secondary-button" id="cancelAction" type="button">Cancel</button></div>');
    }
  }

  function hidePreview() {
    pendingAction = null;
    $('#actionPreview').classList.add('hidden');
    $('#actionPreview').innerHTML = '';
  }

  function confirmPendingAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    if (action.type === 'attendance') {
      action.entries.forEach((entry) => {
        const existing = data.attendance.find((record) => record.workerId === entry.workerId && record.date === action.date);
        if (existing) existing.hours = Number(entry.hours);
        else data.attendance.push({ id: uid(), workerId: entry.workerId, date: action.date, hours: Number(entry.hours) });
      });
      saveData();
      showToast('Attendance saved.');
      say(`Attendance saved for ${action.entries.length} workers.`);
    } else if (action.type === 'advance') {
      data.advances.push({ id: uid(), workerId: action.workerId, date: action.date, amount: action.amount });
      saveData();
      showToast('Advance saved.');
      say('Advance payment saved.');
    } else if (action.type === 'payment') {
      data.payments.push({ id: uid(), workerId: action.workerId, date: action.date, amount: action.amount });
      saveData();
      showToast('Payment saved.');
      say('Payment saved.');
    }
    hidePreview();
    render();
  }

  function startRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast('Voice input is not supported here. Please type your command.');
      $('#voiceStatus').textContent = 'This browser does not support voice recognition. Use the command box instead.';
      return;
    }
    if (recognition) {
      recognition.stop();
      return;
    }
    recognition = new SpeechRecognition();
    recognition.lang = $('#speechLanguage').value;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      $('#micBtn').classList.add('recording');
      $('#micBtn').innerHTML = '<span>■</span><small>Listening… tap to stop</small>';
      $('#voiceStatus').textContent = 'Listening. Speak clearly, then wait for the transcript.';
    };
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      processCommand(transcript);
    };
    recognition.onerror = (event) => {
      $('#voiceStatus').textContent = `Voice input issue: ${event.error}. You can type the same command below.`;
    };
    recognition.onend = () => {
      recognition = null;
      $('#micBtn').classList.remove('recording');
      $('#micBtn').innerHTML = '<span>🎙</span><small>Tap to speak</small>';
    };
    try {
      recognition.start();
    } catch (error) {
      console.error('Could not start voice recognition:', error);
      recognition = null;
      showToast('Could not start microphone. Check permission and try again.');
    }
  }

  function setWorkerFormVisible(visible, worker = null) {
    const form = $('#workerForm');
    form.classList.toggle('hidden', !visible);
    $('#workerName').value = worker ? worker.name : '';
    $('#workerRate').value = worker ? worker.rate : 100;
    form.dataset.editingId = worker ? worker.id : '';
    if (visible) $('#workerName').focus();
  }

  function handleWorkerSubmit(event) {
    event.preventDefault();
    const name = $('#workerName').value.trim();
    const rate = Number($('#workerRate').value);
    const editingId = $('#workerForm').dataset.editingId;
    if (!name || !Number.isFinite(rate) || rate <= 0) return showToast('Enter a worker name and a valid hourly rate.');
    const duplicate = data.workers.find((worker) => worker.name.toLowerCase() === name.toLowerCase() && worker.id !== editingId);
    if (duplicate) return showToast('A worker with that name already exists.');
    if (editingId) {
      const worker = workerById(editingId);
      if (worker) { worker.name = name; worker.rate = rate; }
      showToast('Worker details updated.');
    } else {
      data.workers.push({ id: uid(), name, rate });
      showToast('Worker added.');
    }
    saveData();
    setWorkerFormVisible(false);
    render();
  }

  function deleteWorker(id) {
    const worker = workerById(id);
    if (!worker) return;
    const relatedRecords = data.attendance.some((record) => record.workerId === id) || data.advances.some((record) => record.workerId === id) || data.payments.some((record) => record.workerId === id);
    const warning = relatedRecords ? ' This also removes their attendance, advance and payment history from this device.' : '';
    if (!window.confirm(`Delete ${worker.name}?${warning}`)) return;
    data.workers = data.workers.filter((item) => item.id !== id);
    data.attendance = data.attendance.filter((item) => item.workerId !== id);
    data.advances = data.advances.filter((item) => item.workerId !== id);
    data.payments = data.payments.filter((item) => item.workerId !== id);
    saveData();
    render();
    showToast('Worker and related records deleted.');
  }

  function removeAttendance(id) {
    if (!window.confirm('Remove this attendance entry?')) return;
    data.attendance = data.attendance.filter((record) => record.id !== id);
    saveData();
    render();
    showToast('Attendance entry removed.');
  }

  function readWeeklySummary() {
    const start = mondayOf($('#weekDate').value || todayISO());
    const end = addDays(start, 6);
    const earned = data.attendance.filter((record) => record.date >= start && record.date <= end)
      .reduce((sum, record) => sum + Number(record.hours) * Number(workerById(record.workerId)?.rate || 0), 0);
    const advances = data.advances.filter((record) => record.date >= start && record.date <= end)
      .reduce((sum, record) => sum + Number(record.amount), 0);
    const payments = data.payments.filter((record) => record.date >= start && record.date <= end)
      .reduce((sum, record) => sum + Number(record.amount), 0);
    say(`Weekly summary from ${dateLabel(start)} to ${dateLabel(end)}. Earned ${money(earned)}. Advances ${money(advances)}. Payments ${money(payments)}. Net due ${money(earned - advances - payments)}.`);
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ ...data, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `thekedarbolo-records-${todayISO()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast('Records exported as JSON.');
  }

  function restoreDemo() {
    if (!window.confirm('Restore the sample workers and today’s sample attendance? This replaces all current records on this device.')) return;
    data = sampleData();
    saveData();
    render();
    showToast('Sample data restored.');
  }

  function bindEvents() {
    $('#micBtn').addEventListener('click', startRecognition);
    $('#commandForm').addEventListener('submit', (event) => {
      event.preventDefault();
      processCommand($('#commandInput').value);
    });
    $('#actionPreview').addEventListener('click', (event) => {
      if (event.target.id === 'confirmAction') confirmPendingAction();
      if (event.target.id === 'cancelAction') { hidePreview(); showToast('Command cancelled.'); }
    });
    $('#addWorkerToggle').addEventListener('click', () => setWorkerFormVisible(true));
    $('#cancelWorker').addEventListener('click', () => setWorkerFormVisible(false));
    $('#workerForm').addEventListener('submit', handleWorkerSubmit);
    $('#workersTable').addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-edit-worker]');
      const deleteButton = event.target.closest('[data-delete-worker]');
      if (editButton) setWorkerFormVisible(true, workerById(editButton.dataset.editWorker));
      if (deleteButton) deleteWorker(deleteButton.dataset.deleteWorker);
    });
    $('#attendanceTable').addEventListener('click', (event) => {
      const button = event.target.closest('[data-delete-attendance]');
      if (button) removeAttendance(button.dataset.deleteAttendance);
    });
    $('#attendanceDate').addEventListener('change', render);
    $('#weekDate').addEventListener('change', renderWeeklySummary);
    $('#readSummaryBtn').addEventListener('click', readWeeklySummary);
    $('#exportBtn').addEventListener('click', exportData);
    $('#resetDemoBtn').addEventListener('click', restoreDemo);
    document.querySelectorAll('[data-command]').forEach((button) => {
      button.addEventListener('click', () => {
        $('#commandInput').value = button.dataset.command;
        processCommand(button.dataset.command);
      });
    });
  }

  function init() {
    $('#attendanceDate').value = todayISO();
    $('#weekDate').value = todayISO();
    bindEvents();
    render();
    // Persist initial sample data so the first refresh does not create new sample IDs.
    if (!localStorage.getItem(STORAGE_KEY)) saveData();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
