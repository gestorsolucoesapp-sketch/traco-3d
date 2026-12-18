// 🗂️ Project Model Canvas (PM Canvas, Finocchio) dentro de cada projeto: post-its por bloco, ✨ IA, 🎤 pitch, PNG.
(() => {
  const $ = (id) => document.getElementById(id);
  const painel = $('projetosMode'); if (!painel) return;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BLOCOS = [
    // id, título, ícone, pergunta, coluna, linha inicial, altura (grade 5 × 6)
    ['justificativas', 'Justificativas', '💬', 'Por quê? · passado', 1, 1, 2],
    ['objetivo', 'Objetivo SMART', '🎯', 'Por quê?', 1, 3, 2],
    ['beneficios', 'Benefícios', '📈', 'Por quê? · futuro', 1, 5, 2],
    ['produto', 'Produto', '📦', 'O quê?', 2, 1, 3],
    ['requisitos', 'Requisitos', '📝', 'O quê?', 2, 4, 3],
    ['stakeholders', 'Stakeholders & fatores externos', '🤝', 'Quem?', 3, 1, 3],
    ['equipe', 'Equipe', '👥', 'Quem?', 3, 4, 3],
    ['premissas', 'Premissas', '☁️', 'Como?', 4, 1, 2],
    ['entregas', 'Grupo de entregas', '🧱', 'Como?', 4, 3, 2],
    ['restricoes', 'Restrições', '⛔', 'Como?', 4, 5, 2],
    ['riscos', 'Riscos', '💣', 'Quando? Quanto?', 5, 1, 2],
    ['linha_do_tempo', 'Linha do tempo', '⏱️', 'Quando?', 5, 3, 2],
    ['custos', 'Custos', '💲', 'Quanto?', 5, 5, 2],
  ];
  // ---------- custos e tempos escritos nos post-its ----------
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const numBR = (t) => { let s = String(t ?? '').replace(/[R$\s]/g, ''); if (!s) return null; s = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/\.(?=\d{3}(\D|$))/g, ''); const v = parseFloat(s); return Number.isFinite(v) ? v : null; };
  const N = '(\\d[\\d.]*(?:,\\d+)?)';
  // lê "R$ 7.399,00", "0,85 por peça", "12 x R$ 5,00"; o que a pessoa digitou nos campos vale mais que o texto
  function custoNota(n) {
    const t = String(n.t || '');
    const uni = new RegExp(`(?:R\\$\\s*)?${N}\\s*(?:reais\\s*)?(?:\\/|por\\s+|cada\\s+|a\\s+)(pe[çc]a|hora|h\\b|unidade|un\\b|molde|dia|m[êe]s|semana|kg|metro|m\\b|pessoa)`, 'i').exec(t);
    const vez = new RegExp(`(\\d+)\\s*[x×]\\s*R\\$\\s*${N}`, 'i').exec(t), rs = new RegExp(`R\\$\\s*${N}(\\s*mil\\b)?`, 'i').exec(t);
    let v = null, q = null, un = '';
    if (vez) { q = +vez[1]; v = numBR(vez[2]); } else if (uni) { v = numBR(uni[1]); un = uni[2].toLowerCase(); } else if (rs) v = numBR(rs[1]) * (rs[2] ? 1000 : 1);
    if (n.v != null) v = n.v; if (n.qtd != null) q = n.qtd;
    if (q == null && !un) q = 1;
    return { v, q, un, fora: Boolean(n.fora), total: v != null && q != null ? v * q : null, falta: v == null ? 'valor' : q == null ? 'qtd' : '' };
  }
  function custosCanvas(p) {
    const l = (p?.canvas?.custos || []).filter((n) => n.t?.trim() || n.v != null).map(custoNota), fora = l.filter((x) => x.fora).length, dentro = l.filter((x) => !x.fora), ok = dentro.filter((x) => x.total != null);
    return { total: ok.reduce((s, x) => s + x.total, 0), n: dentro.length, fora, ok: ok.length, semQtd: dentro.filter((x) => x.falta === 'qtd').length, semValor: dentro.filter((x) => x.falta === 'valor').length };
  }
  const UNI = { semana: ['semana', 'semanas'], mes: ['mês', 'meses'], dia: ['dia', 'dias'], hora: ['hora', 'horas'] };
  // soma os tempos da Linha do tempo: "Semana 1", "Semanas 4-9" (cada semana conta uma vez) e durações como "3 dias"
  function tempoCanvas(p) {
    const marc = { semana: new Set(), mes: new Set(), dia: new Set() }, dur = { mes: 0, semana: 0, dia: 0, hora: 0 }; let sem = 0, n = 0;
    for (const nota of p?.canvas?.linha_do_tempo || []) {
      const t = String(nota.t || '').toLowerCase().replace(/m[êe]s(es)?\b/g, 'mes'); if (!t.trim()) continue; n++;
      let achou = false;
      for (const m of t.matchAll(/\b(semana|mes|dia)s?\s+(\d{1,3}(?!\d|\/)(?:\s*(?:-|–|—|a|à|até|e|,)\s*(?:semana\s+|mes\s+|dia\s+)?\d{1,3}(?![\d/]|\s*(?:semana|mes|dia|hora)))*)/g)) {
        let ant = null, faixa = false;
        for (const k of m[2].match(/\d+|-|–|—|até|à|a(?=\s)/g) || []) {
          if (!/\d/.test(k)) { faixa = true; continue; } const x = +k;
          if (faixa && ant != null && x >= ant) for (let i = ant; i <= x; i++) marc[m[1]].add(i); else marc[m[1]].add(x);
          ant = x; faixa = false; achou = true;
        }
      }
      if (!achou) for (const m of t.matchAll(/(\d+(?:,\d+)?)\s*(semana|mes|dia|hora)s?\b/g)) { dur[m[2]] += parseFloat(m[1].replace(',', '.')); achou = true; }
      if (!achou) sem++;
    }
    const partes = [], obs = [];
    for (const u of ['mes', 'semana', 'dia', 'hora']) { const v = dur[u] + (marc[u]?.size || 0); if (v) partes.push(`${String(v).replace('.', ',')} ${UNI[u][v === 1 ? 0 : 1]}`); }
    for (const u of ['mes', 'semana', 'dia']) if (marc[u].size) {
      const max = Math.max(...marc[u]), min = Math.min(...marc[u]), vao = []; for (let i = min; i < max; i++) if (!marc[u].has(i)) vao.push(i);
      obs.push(`termina ${u === 'semana' ? 'na' : 'no'} ${UNI[u][0]} ${max}`); if (vao.length) obs.push(`${UNI[u][vao.length > 1 ? 1 : 0]} ${vao.join(', ')} sem atividade`);
    }
    if (sem && partes.length) obs.push(`${sem} sem tempo`);
    return { texto: partes.join(' + '), obs: obs.join(' · '), n };
  }
  const totalBloco = (p, k) => { if (k === 'custos') { const c = custosCanvas(p); return c.ok ? `Total ${brl(c.total)}` : ''; } if (k === 'linha_do_tempo') { const t = tempoCanvas(p).texto; return t ? `Soma ${t}` : ''; } return ''; };
  const campo = (x) => (x == null ? '' : String(x).replace('.', ','));
  const dinheiro = (x) => (x == null ? '' : x.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }));
  const linhaCusto = (n) => { const c = custoNota(n); return `<div class="pmc-custo${c.fora ? ' fora' : ''}" data-cid="${n.id}"><label class="pmc-liga"><input type="checkbox" role="switch" data-cl ${c.fora ? '' : 'checked'}><span>${c.fora ? 'Desligado: não soma' : 'Ligado: soma no total'}</span></label><label>Qtd<input inputmode="decimal" data-cq value="${campo(c.q)}" class="${c.falta === 'qtd' ? 'falta' : ''}"></label><label>Valor R$<input inputmode="decimal" data-cv value="${dinheiro(c.v)}"></label><b>${c.total != null ? '= ' + brl(c.total) : c.falta === 'qtd' ? 'falta a quantidade' : ''}</b></div>`; };

  const COR = { usuario: '#ffe57a', ia: '#bfe0ff' };

  // abas internas do projeto: Peças 3D | Canvas
  const corpo = painel.querySelector('.prj-corpo');
  const abas = document.createElement('div'); abas.className = 'prj-abas';
  abas.innerHTML = '<button type="button" data-a="pecas" class="on">🧩 Peças 3D</button><button type="button" data-a="canvas">🗂️ Canvas do projeto</button>';
  corpo.before(abas);
  const area = document.createElement('div'); area.className = 'pmc'; area.hidden = true;
  area.innerHTML = `
    <div class="pmc-barra">
      <button type="button" class="pmc-ia" data-c="ia">✨ Preencher com IA</button>
      <button type="button" data-c="pitch">🎤 Pitch</button>
      <button type="button" data-c="png">⬇ Imagem</button>
      <button type="button" data-c="limpaia" title="Apagar só os post-its azuis (sugeridos pela IA)">🧹 Tirar sugestões da IA</button>
      <span class="pmc-zoom"><button type="button" data-z="-">−</button><b id="pmcZ">100%</b><button type="button" data-z="+">＋</button></span>
      <span class="pmc-msg" id="pmcMsg"></span>
    </div>
    <p class="pmc-dica">Amarelo = seu · azul = sugestão da IA (toque para editar; apague o que não servir). Deslize para o lado no celular.</p>
    <div class="pmc-rola"><div class="pmc-grade" id="pmcGrade"></div></div>
    <dialog class="ras-dlg pmc-dlg" id="pmcPitch"><form method="dialog"><h3>🎤 Pitch do projeto</h3><div id="pmcPitchTxt" class="pmc-pitch"></div>
      <div class="ras-acoes"><button type="button" class="secondary-button" data-p="copiar">Copiar</button><button class="primary-button">Fechar</button></div></form></dialog>`;
  corpo.after(area);
  // abas internas do projeto (outras abas, como o Cronograma, entram aqui pelo mesmo clique)
  abas.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    abas.querySelectorAll('button').forEach((q) => q.classList.toggle('on', q === b));
    corpo.hidden = b.dataset.a !== 'pecas'; area.hidden = b.dataset.a !== 'canvas'; if (!area.hidden) monta();
    document.dispatchEvent(new CustomEvent('traco-prj-aba', { detail: b.dataset.a }));
  });

  const P = () => window.tracoProjetos?.atual?.();
  const salvar = () => window.tracoProjetos?.salvar?.();
  const notas = (p, k) => ((p.canvas ||= {})[k] ||= []);
  const novoId = () => Math.random().toString(36).slice(2, 9);

  let monta = function () {
    const p = P(); if (!p) return;
    $('pmcGrade').innerHTML = BLOCOS.map(([k, t, ic, q, c, l, a]) => `
      <section class="pmc-bloco" data-k="${k}" style="grid-column:${c};grid-row:${l} / span ${a}">
        <header><span>${ic}</span><div><b>${esc(t)}</b><small>${esc(q)}${(() => { const v = notas(p, k).filter((n) => n.t?.trim()), f = v.filter((n) => n.ok).length; return v.length && f ? ` · <em class="pmc-feito">✓ ${f}/${v.length}</em>` : ''; })()}</small></div><button type="button" data-add="${k}" title="Novo post-it">＋</button></header>
        <div class="pmc-notas">${notas(p, k).map((n) => `<div class="pmc-nota${n.ok ? ' ok' : ''}" data-id="${n.id}" style="background:${n.ia ? COR.ia : COR.usuario}"><button type="button" class="pmc-chk" data-chk="${n.id}" data-k="${k}" title="Marcar como feito" aria-pressed="${!!n.ok}">${n.ok ? '✓' : ''}</button><textarea rows="2" data-k="${k}" data-id="${n.id}">${esc(n.t)}</textarea><button type="button" class="pmc-x" data-del="${n.id}" data-k="${k}" title="Apagar">×</button>${k === 'custos' ? linhaCusto(n) : ''}</div>`).join('')}</div>
        ${k === 'custos' || k === 'linha_do_tempo' ? `<p class="pmc-total" data-tot="${k}">${totalBloco(p, k)}</p>` : ''}
      </section>`).join('');
    $('pmcGrade').querySelectorAll('textarea').forEach(ajusta);
  };
  function ajusta(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
  function somas() { const p = P(); $('pmcGrade').querySelectorAll('[data-tot]').forEach((el) => (el.textContent = totalBloco(p, el.dataset.tot))); }
  function atualizaCusto(cx, n, menos) { // refaz só os campos que não estão sendo digitados
    const c = custoNota(n), q = cx.querySelector('[data-cq]'), v = cx.querySelector('[data-cv]');
    if (menos !== q) q.value = campo(c.q); if (menos !== v) v.value = dinheiro(c.v); q.classList.toggle('falta', c.falta === 'qtd');
    cx.querySelector('b').textContent = c.total != null ? '= ' + brl(c.total) : c.falta === 'qtd' ? 'falta a quantidade' : '';
  }
  $('pmcGrade').addEventListener('input', (e) => {
    const cx = e.target.closest('.pmc-custo'); if (!cx) return;
    const n = notas(P(), 'custos').find((x) => x.id === cx.dataset.cid); if (!n) return;
    if ('cl' in e.target.dataset) { // liga/desliga este custo no total
      if (e.target.checked) delete n.fora; else n.fora = true;
      cx.classList.toggle('fora', Boolean(n.fora)); cx.querySelector('.pmc-liga span').textContent = n.fora ? 'Desligado: não soma' : 'Ligado: soma no total'; somas(); salvar(); return;
    }
    const k = 'cq' in e.target.dataset ? 'qtd' : 'v', x = numBR(e.target.value); if (x == null) delete n[k]; else n[k] = x;
    atualizaCusto(cx, n, e.target); somas(); salvar();
  });
  $('pmcGrade').addEventListener('focusout', (e) => { const cx = e.target.closest('.pmc-custo'), n = cx && notas(P(), 'custos').find((x) => x.id === cx.dataset.cid); if (n) atualizaCusto(cx, n); });
  $('pmcGrade').addEventListener('input', (e) => {
    const ta = e.target; if (ta.tagName !== 'TEXTAREA') return;
    const n = notas(P(), ta.dataset.k).find((x) => x.id === ta.dataset.id); if (n) { n.t = ta.value; n.ia = false; ta.parentElement.style.background = COR.usuario; salvar(); const cx = ta.parentElement.querySelector('.pmc-custo'); if (cx) atualizaCusto(cx, n); somas(); }
    ajusta(ta);
  });
  $('pmcGrade').addEventListener('focusout', (e) => { // post-it vazio some
    const ta = e.target; if (ta.tagName !== 'TEXTAREA' || ta.value.trim() || ta.parentElement.contains(e.relatedTarget)) return;
    const p = P(), l = notas(p, ta.dataset.k), i = l.findIndex((x) => x.id === ta.dataset.id); if (i >= 0) { l.splice(i, 1); salvar(); setTimeout(monta, 0); }
  });
  $('pmcGrade').addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]'), del = e.target.closest('[data-del]'), chk = e.target.closest('[data-chk]'), p = P();
    if (chk) { const n = notas(p, chk.dataset.k).find((x) => x.id === chk.dataset.chk); if (n) { n.ok = !n.ok; salvar(); monta(); } return; }
    if (add) { const n = { id: novoId(), t: '', ia: false }; notas(p, add.dataset.add).push(n); salvar(); monta(); $('pmcGrade').querySelector(`textarea[data-id="${n.id}"]`)?.focus(); }
    if (del) { const l = notas(p, del.dataset.k), i = l.findIndex((x) => x.id === del.dataset.del); if (i >= 0) { l.splice(i, 1); salvar(); monta(); } }
  });

  // ---------- IA ----------
  function contexto(p) {
    const q = (window.tracoRascunhos?.quadros?.() || []).find((x) => x.id === p.quadro);
    const quadro = q ? q.objs.filter((o) => (o.t === 'nota' || o.t === 'texto') && o.texto?.trim()).map((o) => '- ' + o.texto.trim().replace(/\s+/g, ' ')).join('\n') : '';
    const pecas = p.spec ? [p.spec.resumo, ...(p.spec.pecas || []).map((x) => `- ${x.nome}`), ...(p.spec.componentes || []).map((c) => `- comprar: ${c.nome}`)].filter(Boolean).join('\n') : '';
    const canvas = JSON.stringify(Object.fromEntries(BLOCOS.map(([k]) => [k, notas(p, k).filter((n) => n.t.trim()).map((n) => n.t)])));
    return { nome: p.nome, ideia: [p.ideia, p.pedido].filter(Boolean).join(' — '), quadro, pecas, canvas };
  }
  const msg = (t) => ($('pmcMsg').textContent = t);
  area.querySelector('[data-c=ia]').onclick = async (e) => {
    const p = P(), b = e.currentTarget; if (!p) return;
    if (!(p.ideia || '').trim() && !p.quadro && !p.spec) { msg('Escreva a ideia do projeto (primeira aba) ou ligue um quadro.'); return; }
    b.disabled = true; msg('✨ Preenchendo o canvas… (20 a 40 s)');
    try {
      const r = await window.tracoChamarIA({ canvas: contexto(p) });
      let n = 0;
      for (const [k] of BLOCOS) for (const t of Array.isArray(r[k]) ? r[k] : []) {
        const s = String(t || '').trim(); if (!s || notas(p, k).some((x) => x.t.trim().toLowerCase() === s.toLowerCase())) continue;
        notas(p, k).push({ id: novoId(), t: s.slice(0, 200), ia: true }); n++;
      }
      salvar(); monta(); msg(n ? `✨ ${n} post-its sugeridos (azuis).` : 'A IA não tinha nada novo para sugerir.');
    } catch (err) { msg(String(err.message || err)); }
    b.disabled = false;
  };
  area.querySelector('[data-c=limpaia]').onclick = () => {
    const p = P(); let n = 0; for (const [k] of BLOCOS) { const l = notas(p, k), antes = l.length; p.canvas[k] = l.filter((x) => !x.ia); n += antes - p.canvas[k].length; }
    if (!n) { msg('Não há sugestões da IA.'); return; } salvar(); monta(); msg(`🧹 ${n} sugestões tiradas.`);
  };
  area.querySelector('[data-c=pitch]').onclick = async (e) => {
    const p = P(), b = e.currentTarget, vazio = BLOCOS.every(([k]) => !notas(p, k).some((n) => n.t.trim()));
    if (vazio) { msg('Preencha o canvas primeiro (ou use ✨ Preencher com IA).'); return; }
    b.disabled = true; msg('🎤 Escrevendo o pitch…');
    try {
      const r = await window.tracoChamarIA({ canvas: { ...contexto(p), fase: 'pitch' } });
      p.pitch = r.pitch || ''; salvar();
      $('pmcPitchTxt').innerHTML = esc(p.pitch).split(/\n+/).map((x) => `<p>${x}</p>`).join('') + ((r.lacunas || []).length ? `<div class="prj-aviso"><b>Vale completar</b><ul>${r.lacunas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
      $('pmcPitch').showModal(); msg('');
    } catch (err) { msg(String(err.message || err)); }
    b.disabled = false;
  };
  $('pmcPitch').querySelector('[data-p=copiar]').onclick = async (e) => { try { await navigator.clipboard.writeText(P()?.pitch || ''); e.target.textContent = 'Copiado ✓'; } catch { e.target.textContent = 'Não deu para copiar'; } };

  // ---------- imagem (PNG) ----------
  area.querySelector('[data-c=png]').onclick = () => {
    const p = P(); const W = 2400, H = 1500, m = 40, top = 110, cw = (W - 2 * m) / 5, rh = (H - top - m) / 6;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111'; g.font = '800 44px Manrope, Arial'; g.textBaseline = 'top';
    g.fillText(`${p.nome} — Project Model Canvas`, m, 36);
    const quebra = (t, w, f) => { g.font = f; const out = []; let l = ''; for (const x of t.split(/\s+/)) { const n = l ? l + ' ' + x : x; if (g.measureText(n).width > w && l) { out.push(l); l = x; } else l = n; } if (l) out.push(l); return out; };
    for (const [k, t, ic, , col, lin, alt] of BLOCOS) {
      const x = m + (col - 1) * cw, y = top + (lin - 1) * rh, w = cw - 10, h = alt * rh - 10;
      g.strokeStyle = '#bbb'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
      g.fillStyle = '#111'; g.font = '800 26px Manrope, Arial'; g.fillText(`${ic} ${t}`, x + 14, y + 12);
      const tb = totalBloco(p, k); if (tb) { g.font = '800 20px Manrope, Arial'; g.textAlign = 'right'; g.fillText(tb, x + w - 14, y + 15); g.textAlign = 'left'; }
      let yy = y + 54, xx = x + 12; const nw = (w - 36) / 2;
      for (const n of notas(p, k).filter((q) => q.t.trim())) {
        const lin2 = quebra(n.t, nw - 20, '600 19px DM Sans, Arial').slice(0, 5), nh = 18 + lin2.length * 23;
        if (yy + nh > y + h - 8) { if (xx === x + 12) { xx += nw + 12; yy = y + 54; } else break; }
        if (yy + nh > y + h - 8) break;
        g.fillStyle = n.ia ? COR.ia : COR.usuario; g.fillRect(xx, yy, nw, nh); g.fillStyle = '#1b1b1b'; g.font = '600 19px DM Sans, Arial';
        if (n.ok) { g.fillStyle = '#1f9d55'; g.font = '800 20px DM Sans, Arial'; g.fillText('✓', xx + nw - 24, yy + 8); g.fillStyle = '#1b1b1b99'; g.font = '600 19px DM Sans, Arial'; }
        lin2.forEach((l, i) => { g.fillText(l, xx + 10, yy + 9 + i * 23); if (n.ok) g.fillRect(xx + 10, yy + 20 + i * 23, g.measureText(l).width, 2); }); yy += nh + 10;
      }
    }
    c.toBlob((bl) => { const u = URL.createObjectURL(bl), a = document.createElement('a'); a.href = u; a.download = `canvas-${p.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase()}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); });
  };

  // ---------- zoom do canvas (botões e pinça com dois dedos) ----------
  let zoom = 1; try { zoom = +localStorage.getItem('traco-pmc-zoom') || 1; } catch { /* */ }
  function aplicaZoom(z, cx, cy) {
    const rola = area.querySelector('.pmc-rola'), g = $('pmcGrade'), antes = zoom;
    zoom = Math.max(.4, Math.min(2.5, z)); g.style.zoom = zoom; $('pmcZ').textContent = Math.round(zoom * 100) + '%';
    if (cx != null) { const r = rola.getBoundingClientRect(), px = cx - r.left; rola.scrollLeft = (rola.scrollLeft + px) * zoom / antes - px; }
    try { localStorage.setItem('traco-pmc-zoom', String(zoom)); } catch { /* */ }
  }
  area.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => aplicaZoom(zoom * (b.dataset.z === '+' ? 1.2 : 1 / 1.2))));
  const toques = new Map(); let d0 = 0;
  const rola = area.querySelector('.pmc-rola');
  rola.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { const [a, b] = e.touches; d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); } }, { passive: true });
  rola.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2 || !d0) return; e.preventDefault();
    const [a, b] = e.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    aplicaZoom(zoom * d / d0, (a.clientX + b.clientX) / 2); d0 = d;
  }, { passive: false });
  rola.addEventListener('touchend', (e) => { if (e.touches.length < 2) d0 = 0; });
  rola.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); aplicaZoom(zoom * Math.exp(-e.deltaY * .01), e.clientX); }, { passive: false });
  void toques;
  const montaAntes = monta; monta = function () { montaAntes(); aplicaZoom(zoom); };

  // trocou de projeto → redesenha se o canvas estiver aberto
  document.addEventListener('traco-projeto', () => { if (!area.hidden) monta(); });
  // leva até um bloco do canvas (ex.: Custos) e pisca
  function irPara(k) {
    painel.querySelector('.prj-abas [data-a=canvas]')?.click();
    setTimeout(() => { const b = $('pmcGrade').querySelector(`[data-k="${k}"].pmc-bloco`); if (!b) return; const rl = area.querySelector('.pmc-rola'), r = b.getBoundingClientRect(), q = rl.getBoundingClientRect(); rl.scrollLeft += r.left - q.left - (q.width - r.width) / 2; scrollBy(0, r.top - 120); b.classList.add('pisca'); setTimeout(() => b.classList.remove('pisca'), 2200); }, 120);
  }
  window.tracoCanvas = { irPara, BLOCOS, custoNota, custos: custosCanvas, tempo: tempoCanvas, totalBloco, notas: (p, k) => (p.canvas?.[k] || []).filter((n) => n.t?.trim()) };
})();
