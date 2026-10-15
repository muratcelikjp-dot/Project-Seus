(function () {
  const STORAGE_KEY = 'rpg-quest-radar-layout-v1';
  const HOLD_MS = 1750;
  const CARD_HEIGHT = 72;
  const ROW_GAP = 38;
  const groups = [
    { id: 'strength', label: 'Strength', icon: 'ti-run', color: '#41E6A4', options: ['Gym', 'Home Exercises', 'Running'] },
    { id: 'intelligence', label: 'Intelligence', icon: 'ti-book', color: '#35F4E6', options: ['Studying', 'Coding'] },
    { id: 'charisma', label: 'Charisma', icon: 'ti-messages', color: '#F06AA6', options: ['Social Event', 'Crowd Speech', 'Start Conversation'] },
    { id: 'willpower', label: 'Willpower', icon: 'ti-flame', color: '#FF5C7A', options: ['Clean Up Your Room', 'Cold Shower', 'Wake Up Early'] }
  ];
  const map = document.getElementById('radar-map');
  const items = document.getElementById('radar-items');
  const categories = document.getElementById('radar-category-menu');
  const activities = document.getElementById('radar-activity-menu');
  const addButton = document.getElementById('radar-new-quest');
  let layout = {};
  let charging = null;

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) layout = saved;
  } catch (error) {
    console.warn('Quest map positions could not be loaded.', error);
  }

  function saveLayout() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layout)); }
    catch (error) { console.warn('Quest map positions could not be saved.', error); }
  }

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function positionFor(quest, index) {
    const stored = layout[quest.id];
    if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) {
      return { x: clamp(stored.x, 0, 1), y: Math.max(12, stored.y) };
    }
    return { x: index % 2 ? .98 : .02, y: 22 + Math.floor(index / 2) * (CARD_HEIGHT + ROW_GAP) };
  }

  function resizeStage(tasks) {
    let bottom = map.clientHeight;
    tasks.forEach((quest, index) => { bottom = Math.max(bottom, positionFor(quest, index).y + CARD_HEIGHT + 28); });
    items.style.height = Math.ceil(bottom) + 'px';
  }

  function stopCharge() {
    if (!charging) return;
    cancelAnimationFrame(charging.frame);
    charging.button.classList.remove('is-charging');
    charging.button.style.setProperty('--progress-deg', '0deg');
    charging = null;
  }

  function complete(questId, button) {
    stopCharge();
    const quest = gs.quests.active.find(item => item.id === questId);
    if (!quest || quest.done) return;
    vibrate(30);
    toggle(questId, button.closest('.radar-quest'));
  }

  function beginCharge(event, questId, button) {
    if (charging || button.disabled || (event.type === 'keydown' && event.repeat)) return;
    if (event.type === 'keydown' && event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.type === 'pointerdown') button.setPointerCapture(event.pointerId);
    const start = performance.now();
    charging = { button, questId, frame: 0 };
    button.classList.add('is-charging');
    function frame(now) {
      if (!charging || charging.button !== button) return;
      const progress = clamp((now - start) / HOLD_MS, 0, 1);
      button.style.setProperty('--progress-deg', (progress * 360) + 'deg');
      if (progress === 1) { complete(questId, button); return; }
      charging.frame = requestAnimationFrame(frame);
    }
    charging.frame = requestAnimationFrame(frame);
  }

  function createQuestNode(quest, index) {
    const group = groups.find(item => item.id === quest.attribute) || groups[1];
    const position = positionFor(quest, index);
    const node = document.createElement('div');
    node.className = 'radar-quest' + (quest.done ? ' is-done' : '');
    node.style.setProperty('--attr', group.color);
    node.style.setProperty('--left', (position.x * Math.max(0, items.clientWidth - parseFloat(getComputedStyle(document.querySelector('.radar-screen')).getPropertyValue('--radar-card-width')))) + 'px');
    node.style.setProperty('--y', position.y + 'px');
    const body = document.createElement('div');
    body.className = 'radar-quest-body';
    body.innerHTML = '<span class="radar-quest-attr"></span><span class="radar-quest-label"></span>';
    body.querySelector('.radar-quest-attr').textContent = group.label;
    body.querySelector('.radar-quest-label').textContent = quest.title;
    const gauge = document.createElement('button');
    gauge.type = 'button';
    gauge.className = 'radar-gauge';
    gauge.innerHTML = '<i class="ti ti-radar" aria-hidden="true"></i>';
    gauge.disabled = !!quest.done;
    gauge.setAttribute('aria-label', quest.done ? quest.title + ' completed' : 'Hold to complete ' + quest.title);
    gauge.addEventListener('pointerdown', event => beginCharge(event, quest.id, gauge));
    gauge.addEventListener('pointerup', stopCharge);
    gauge.addEventListener('pointercancel', stopCharge);
    gauge.addEventListener('lostpointercapture', stopCharge);
    gauge.addEventListener('keydown', event => beginCharge(event, quest.id, gauge));
    gauge.addEventListener('keyup', event => { if (event.key === ' ' || event.key === 'Enter') stopCharge(); });
    gauge.addEventListener('contextmenu', event => event.preventDefault());
    node.append(body, gauge);
    if (!quest.done) attachDrag(body, node, quest.id);
    return node;
  }

  function attachDrag(body, node, questId) {
    let drag = null;
    body.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const bounds = node.getBoundingClientRect();
      drag = { pointerId: event.pointerId, dx: event.clientX - bounds.left, dy: event.clientY - bounds.top };
      node.classList.add('is-dragging');
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      event.preventDefault();
    });
    function move(event) {
      if (!drag || drag.pointerId !== event.pointerId) return;
      const stage = items.getBoundingClientRect();
      const available = Math.max(1, items.clientWidth - node.offsetWidth);
      const x = clamp((event.clientX - stage.left - drag.dx) / available, 0, 1);
      const y = clamp(event.clientY - stage.top - drag.dy, 12, Math.max(12, items.offsetHeight - node.offsetHeight - 12));
      node.style.setProperty('--left', (x * available) + 'px');
      node.style.setProperty('--y', y + 'px');
      layout[questId] = { x, y };
    }
    function finish(event) {
      if (!drag || drag.pointerId !== event.pointerId) return;
      drag = null;
      node.classList.remove('is-dragging');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      saveLayout();
    }
  }

  function render() {
    if (charging) stopCharge();
    const tasks = gs && gs.quests && Array.isArray(gs.quests.active) ? gs.quests.active : [];
    resizeStage(tasks);
    items.replaceChildren(...tasks.map(createQuestNode));
    document.getElementById('radar-empty').hidden = tasks.length > 0;
    document.getElementById('radar-count').textContent = tasks.filter(quest => quest.done).length + ' / ' + tasks.length + ' complete';
    document.getElementById('radar-date').textContent = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date());
  }

  function closeMenu() {
    categories.hidden = true;
    activities.hidden = true;
    addButton.setAttribute('aria-expanded', 'false');
  }

  function showActivities(group) {
    categories.hidden = true;
    activities.hidden = false;
    activities.style.setProperty('--attr', group.color);
    activities.replaceChildren();
    const head = document.createElement('div');
    head.className = 'radar-activity-head';
    const title = document.createElement('span');
    title.textContent = group.label;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'radar-activity-close';
    close.setAttribute('aria-label', 'Close activities');
    close.innerHTML = '<i class="ti ti-x" aria-hidden="true"></i>';
    close.addEventListener('click', closeMenu);
    head.append(title, close);
    const options = document.createElement('div');
    options.className = 'radar-activity-options';
    group.options.forEach(name => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'radar-activity';
      button.textContent = name;
      button.addEventListener('click', () => {
        GameState.set(state => Quests.addQuest(state, {
          title: name, attribute: group.id, difficulty: 'easy', xp: 50
        }));
        gs = GameState.get();
        closeMenu();
        renderHeader();
        renderQuests();
      });
      options.appendChild(button);
    });
    activities.append(head, options);
  }

  groups.forEach(group => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'radar-category';
    button.style.setProperty('--attr', group.color);
    button.innerHTML = '<i class="ti ' + group.icon + '" aria-hidden="true"></i><span>' + group.label + '</span>';
    button.addEventListener('click', () => showActivities(group));
    categories.appendChild(button);
  });
  addButton.addEventListener('click', () => {
    if (addButton.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
    activities.hidden = true;
    categories.hidden = false;
    addButton.setAttribute('aria-expanded', 'true');
  });
  window.addEventListener('resize', render);
  window.QuestRadar = { render };
  render();
})();
