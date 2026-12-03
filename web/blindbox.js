'use strict';

const blindboxPanel = (() => {
  const el = name => document.getElementById('blindbox-' + name);
  const show = (name, visible) => el(name).classList.toggle('hidden', !visible);
  const storageKey = 'qwen-blindbox-job';
  let visible = false, jobId = null, busy = false, timer, polling = false;

  function remember(id) {
    jobId = id;
    try {
      if (id) sessionStorage.setItem(storageKey, id);
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }

  function setEngine(engine) {
    el('engine').textContent = !engine ? '引擎暂未连接' : engine.engine_lost ? '引擎需要重新连接' :
      engine.power?.blocked ? '电源保护中' : engine.state === 'loading' ? '正在加载模型…' :
      engine.loaded ? '引擎已就绪' : '引擎空闲';
  }

  function renderEntry(prefix, entry) {
    el(prefix + '-img').src = entry.url;
    const rarity = el(prefix + '-rarity');
    rarity.textContent = entry.rarity;
    rarity.dataset.rarity = entry.rarity;
    el(prefix + '-prompt').textContent = entry.prompt;
    el(prefix + '-meta').textContent = [
      entry.width && entry.height ? entry.width + ' × ' + entry.height : '',
      entry.steps ? entry.steps + ' 步' : '',
      entry.seed == null ? '' : '种子 ' + entry.seed,
      entry.seconds ? entry.seconds.toFixed(1) + ' 秒' : '',
    ].filter(Boolean).join(' · ');
  }

  async function loadAlbum() {
    show('album-retry', false);
    try {
      const {entries} = await api('/blindbox/album', {signal:AbortSignal.timeout(8000)});
      const cards = entries.map(entry => {
        const card = document.createElement('button');
        card.type = 'button';
        const img = document.createElement('img');
        img.src = entry.thumbnail;
        img.loading = 'lazy';
        img.alt = entry.prompt || '盲盒藏品';
        const badge = document.createElement('span');
        badge.className = 'blindbox-rarity';
        badge.dataset.rarity = badge.textContent = entry.rarity;
        card.append(img, badge);
        card.addEventListener('click', () => {
          renderEntry('detail', entry);
          el('detail').showModal();
        });
        return card;
      });
      el('album-grid').replaceChildren(...cards);
      el('count').textContent = entries.length ? entries.length + ' 件' : '';
      el('album-status').textContent = entries.length ? '' : '开出的图片会出现在这里。';
    } catch (error) {
      el('album-status').textContent = '收藏读取失败。' + error.message;
      show('album-retry', true);
    }
  }

  function setBusy(value) {
    busy = value;
    el('spin').disabled = value;
    for (const radio of el('controls').querySelectorAll('input')) radio.disabled = value;
  }

  async function poll() {
    if (!visible || !jobId || polling) return;
    clearTimeout(timer);
    polling = true;
    show('retry', false);
    try {
      const job = await api('/blindbox/spin/' + jobId, {signal:AbortSignal.timeout(8000)});
      el('status').textContent = job.stage || '排队中';
      el('progress').value = job.progress || 0;
      if (job.status === 'completed' && job.entry) {
        renderEntry('result', job.entry);
        el('original').href = job.entry.url;
        el('spin').textContent = '再开一盒';
        show('result', true);
        endTask();
        if (visible) loadAlbum();
      } else if (!['queued', 'running'].includes(job.status)) {
        el('status').textContent = job.error || (job.status === 'completed' ? '成图不可用' : job.stage || '任务结束');
        endTask();
      } else if (visible) {
        timer = setTimeout(poll, 1300);
      }
    } catch (error) {
      el('status').textContent = error.message;
      if (error.status === 404) endTask();
      else show('retry', true);
    } finally {
      polling = false;
    }
  }

  function endTask() {
    remember(null);
    setBusy(false);
    show('progress', false);
    show('retry', false);
  }

  async function spin() {
    if (!visible || busy) return;
    setBusy(true);
    show('result', false);
    el('status').textContent = '正在抽取盲盒…';
    const quality = el('controls').querySelector('input:checked').value;
    try {
      const result = await api('/blindbox/spin', {method:'POST', body:{quality}});
      remember(result.job_id);
      el('status').textContent = '抽中' + result.rarity + '盲盒，正在排队…';
      el('progress').value = 0;
      show('progress', true);
      poll();
    } catch (error) {
      el('status').textContent = error.message;
      endTask();
    }
  }

  function navigate(active) {
    if (visible === active) return;
    visible = active;
    clearTimeout(timer);
    if (!active) {
      el('detail').close();
      return;
    }
    loadAlbum();
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (!jobId && !busy && /^[a-f0-9]{32}$/.test(saved || '')) remember(saved);
    } catch {}
    if (jobId) {
      setBusy(true);
      show('progress', true);
      poll();
    }
  }

  el('spin').addEventListener('click', spin);
  el('retry').addEventListener('click', poll);
  el('album-retry').addEventListener('click', loadAlbum);
  document.addEventListener('keydown', event => {
    if (!visible || event.code !== 'Space' || event.repeat || event.defaultPrevented
        || el('detail').open || ![document.body, document.documentElement].includes(event.target)) return;
    event.preventDefault();
    spin();
  });
  return {navigate, setEngine};
})();
