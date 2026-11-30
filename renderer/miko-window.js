const channel = new BroadcastChannel('voxmiko-miko');
const messages = document.querySelector('#detachedMessages');

function appendMessage(role, text, options = {}) {
  const item = document.createElement('article'); item.className = `detached-message detached-message--${role}`;
  const copy = document.createElement('p'); copy.textContent = text; item.append(copy);
  if (options.actions?.length) {
    const actions = document.createElement('div'); actions.className = 'detached-actions';
    options.actions.forEach((action) => {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.action = action.id; button.textContent = action.label; actions.append(button);
    });
    item.append(actions);
  }
  if (options.id) {
    const feedback = document.createElement('div'); feedback.className = 'detached-feedback';
    const label = document.createElement('span'); label.textContent = 'Помогло?';
    ['Да', 'Нет'].forEach((value) => { const button = document.createElement('button'); button.type = 'button'; button.dataset.feedback = String(value === 'Да'); button.dataset.exchangeId = options.id; button.textContent = value; feedback.append(button); });
    feedback.prepend(label); item.append(feedback);
  }
  messages.append(item);
  while (messages.children.length > 28) messages.firstElementChild?.remove();
  messages.scrollTop = messages.scrollHeight;
}

function sendQuery(text) {
  const query = String(text || '').trim().slice(0, 500);
  if (!query) return;
  appendMessage('user', query);
  channel.postMessage({ type: 'query', text: query, requestId: `${Date.now()}` });
}

channel.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'snapshot') {
    if (!messages.children.length) {
      const recent = Array.isArray(data.recent) ? data.recent : [];
      recent.forEach((message) => appendMessage(message.role === 'miko' ? 'miko' : 'user', message.text));
      if (!recent.length) appendMessage('miko', 'Я подключена к текущей студии. Спросите о микрофоне, шуме, задержке или пресете.');
    }
    const context = data.context || {};
    document.querySelector('#detachedContext').textContent = `${context.running ? 'LIVE' : 'ГОТОВ'} · ${context.deviceLabel || 'микрофон не выбран'} · ${context.profile || 'профиль'}`;
  }
  if (data.type === 'response') appendMessage('miko', data.text, { id: data.id, actions: data.actions });
  if (data.type === 'action-result') appendMessage('miko', data.message);
  if (data.type === 'advice') appendMessage('miko', `Я заметила: ${data.text}`, { actions: data.actions });
  if (data.type === 'memory') document.querySelector('#detachedMemory').textContent = `Память ${data.stats.size} · ${data.stats.facts} связей`;
});

document.querySelector('#detachedForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.querySelector('#detachedInput'); sendQuery(input.value); input.value = '';
});
document.querySelectorAll('[data-prompt]').forEach((button) => button.addEventListener('click', () => sendQuery(button.dataset.prompt)));
messages.addEventListener('click', (event) => {
  const action = event.target.closest('[data-action]');
  if (action) { action.disabled = true; channel.postMessage({ type: 'action', actionId: action.dataset.action }); }
  const feedback = event.target.closest('[data-feedback]');
  if (feedback) {
    channel.postMessage({ type: 'feedback', exchangeId: feedback.dataset.exchangeId, helpful: feedback.dataset.feedback === 'true' });
    feedback.parentElement.querySelectorAll('button').forEach((button) => { button.disabled = true; });
    feedback.parentElement.querySelector('span').textContent = 'Запомнила';
  }
});
document.querySelectorAll('[data-miko-window]').forEach((button) => button.addEventListener('click', () => window.voxMikoDesktop?.mikoWindowControl?.(button.dataset.mikoWindow)));
window.addEventListener('beforeunload', () => channel.close());

try {
  const saved = JSON.parse(localStorage.getItem('voxmiko-state-v1') || '{}');
  if (['sakura', 'midnight', 'polar'].includes(saved.theme)) document.documentElement.dataset.theme = saved.theme;
} catch { /* keep default theme */ }

channel.postMessage({ type: 'ready' });
