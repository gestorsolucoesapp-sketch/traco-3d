// 🌬️ Túnel de vento 2D da Modelagem 3D: corta o modelo num plano e roda um escoamento (Lattice-Boltzmann D2Q9)
// num trabalhador, desenhando o vento ao vivo. Compara dois modelos no mesmo túnel. Funciona sem internet.
(() => {
  const G = window.tracoGeo3D;
  const TM = () => window.tracoModelagem;
  if (!G) return;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (v, c = 1) => (Number.isFinite(+v) ? (+v).toFixed(c).replace('.', ',') : '—');

  // ---------- trabalhador (LBM D2Q9, BGK, rebote no meio do caminho, força por troca de momento) ----------
  const CODIGO = `
  const CX=[0,1,0,-1,0,1,-1,-1,1], CY=[0,0,1,0,-1,1,1,-1,-1], W=[4/9,1/9,1/9,1/9,1/9,1/36,1/36,1/36,1/36], OP=[0,3,4,1,2,7,8,5,6];
  onmessage = (e) => {
    const { nx, ny, solido, U, tau, passos, cada } = e.data, N = nx * ny;
    let f = new Float32Array(9 * N), g = new Float32Array(9 * N);
    const feq = (k, r, ux, uy) => { const cu = 3 * (CX[k] * ux + CY[k] * uy); return W[k] * r * (1 + cu + 0.5 * cu * cu - 1.5 * (ux * ux + uy * uy)); };
    for (let i = 0; i < N; i++) for (let k = 0; k < 9; k++) f[k * N + i] = feq(k, 1, solido[i] ? 0 : U, 0);
    const ent = new Float32Array(9); for (let k = 0; k < 9; k++) ent[k] = feq(k, 1, U, 0);
    const vel = new Float32Array(N); let soma = 0, nsoma = 0, somaY = 0; const hist = [];
    for (let t = 1; t <= passos; t++) {
      let Fx = 0, Fy = 0;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const i = y * nx + x; if (solido[i]) continue;
        let r = 0, mx = 0, my = 0;
        for (let k = 0; k < 9; k++) { const v = f[k * N + i]; r += v; mx += CX[k] * v; my += CY[k] * v; }
        const ux = mx / r, uy = my / r; vel[i] = Math.sqrt(ux * ux + uy * uy);
        for (let k = 0; k < 9; k++) {
          const o = f[k * N + i] - (f[k * N + i] - feq(k, r, ux, uy)) / tau;
          let xd = x + CX[k], yd = y + CY[k];
          if (yd < 0) yd = ny - 1; else if (yd >= ny) yd = 0;          // laterais periódicas (margem grande)
          if (xd < 0 || xd >= nx) continue;                            // sai do túnel
          const j = yd * nx + xd;
          if (solido[j]) { g[OP[k] * N + i] = o; Fx += 2 * CX[k] * o; Fy += 2 * CY[k] * o; } // bate e volta
          else g[k * N + j] = o;
        }
      }
      for (let y = 0; y < ny; y++) { // entrada (x=0) com vento U; saída (x=nx-1) com pressão fixa e a velocidade da vizinha
        const a = y * nx, b = y * nx + nx - 1;
        let r = 0, mx = 0, my = 0; for (let k = 0; k < 9; k++) { const v = g[k * N + b - 1]; r += v; mx += CX[k] * v; my += CY[k] * v; }
        for (let k = 0; k < 9; k++) { g[k * N + a] = ent[k]; g[k * N + b] = feq(k, 1, mx / r, my / r); }
      }
      const tmp = f; f = g; g = tmp;
      if (t > passos * 2 / 3) { soma += Fx; somaY += Fy; nsoma++; }
      if (t % 25 === 0) hist.push(Fx);
      if (t % cada === 0 || t === passos) postMessage({ t, vel: vel.slice(), Fx: nsoma ? soma / nsoma : Fx, hist });
    }
    postMessage({ fim: true, Fx: soma / Math.max(1, nsoma), Fy: somaY / Math.max(1, nsoma), hist });
  };`;
  let urlTrab = null;
  const trabalhador = () => { urlTrab ??= URL.createObjectURL(new Blob([CODIGO], { type: 'text/javascript' })); return new Worker(urlTrab); };

  // ---------- geometria: triângulos do modelo → corte → máscara ----------
  function corposDoModelo(m, comRef) {
    const out = [];
    for (const c of m.corpos || []) {
      if (c.visivel === false) continue;
      if (c.mat === 'ref' && (!comRef || /h[ée]lice/i.test(c.nome || ''))) continue;
      let tris;
      if (c.contorno?.t === 'malha') { tris = G.aplicar(c.contorno.tris || [], G.matriz(c)); const g = m.grupos?.[c.grupo]; if (g) tris = G.aplicar(tris, G.matriz(g)); }
      else tris = G.corpo(c, m.grupos || {}).tris;
      if (tris.length) out.push(tris);
    }
    return out;
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function plano(cen) { // p0, normal n, eixo do vento eu (para onde o ar vai), eixo cruzado ev
    if (cen.tipo === 'frente') return { p0: [cen.pos, 0, 0], n: [1, 0, 0], eu: [0, -1, 0], ev: [0, 0, 1] };
    if (cen.tipo === 'lado') return { p0: [0, cen.pos, 0], n: [0, 1, 0], eu: [-1, 0, 0], ev: [0, 0, 1] };
    const a = cen.ang * Math.PI / 180, d = [Math.cos(a), Math.sin(a), 0];
    return { p0: [d[0] * cen.pos, d[1] * cen.pos, 0], n: d, eu: [0, 0, -1], ev: [-d[1], d[0], 0], vmax: 20 }; // só o que está perto do braço
  }
  function segmentos(corpos, P) { // por corpo: lista de segmentos (u1,v1,u2,v2) no plano
    const res = [];
    for (const tris of corpos) {
      const seg = [];
      for (const t of tris) {
        const q = t.map((p) => { const r = [p[0] - P.p0[0], p[1] - P.p0[1], p[2] - P.p0[2]]; return [dot(r, P.n) + 1e-7, dot(r, P.eu), dot(r, P.ev)]; });
        const pts = [];
        for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3]; if ((a[0] > 0) !== (b[0] > 0)) { const s = a[0] / (a[0] - b[0]); pts.push([a[1] + s * (b[1] - a[1]), a[2] + s * (b[2] - a[2])]); } }
        if (pts.length === 2) seg.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
      }
      if (seg.length && (!P.vmax || seg.some((s) => Math.min(Math.abs(s[1]), Math.abs(s[3])) < P.vmax))) res.push(seg);
    }
    return res;
  }
  function limites(grupos) { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const s of grupos) for (const [a, c, d, e] of s) { b[0] = Math.min(b[0], a, d); b[1] = Math.min(b[1], c, e); b[2] = Math.max(b[2], a, d); b[3] = Math.max(b[3], c, e); } return b; }
  function mascara(grupos, D) { // D = {nx, ny, u0, v0, h}: célula (x,y) ↔ u = u0 + (x+.5)h
    const { nx, ny, u0, v0, h } = D, m = new Uint8Array(nx * ny);
    for (const seg of grupos) for (let y = 0; y < ny; y++) {
      const v = v0 + (y + 0.5) * h, us = [];
      for (const [a, b, c, d] of seg) if ((b > v) !== (d > v)) us.push(a + (v - b) / (d - b) * (c - a));
      us.sort((p, q) => p - q);
      for (let k = 0; k + 1 < us.length; k += 2) {
        const x0 = Math.max(0, Math.ceil((us[k] - u0) / h - 0.5)), x1 = Math.min(nx - 1, Math.floor((us[k + 1] - u0) / h - 0.5));
        for (let x = x0; x <= x1; x++) m[y * nx + x] = 1;
      }
    }
    // ar preso (sem saída para o túnel) conta como sólido: eletrônica dentro da carcaça, câmera dentro do berço
    const visto = new Uint8Array(nx * ny), fila = [];
    for (let x = 0; x < nx; x++) for (const y of [0, ny - 1]) { const i = y * nx + x; if (!m[i] && !visto[i]) { visto[i] = 1; fila.push(i); } }
    for (let y = 0; y < ny; y++) for (const x of [0, nx - 1]) { const i = y * nx + x; if (!m[i] && !visto[i]) { visto[i] = 1; fila.push(i); } }
    while (fila.length) { const i = fila.pop(), x = i % nx, y = (i / nx) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue; const j = Y * nx + X; if (!m[j] && !visto[j]) { visto[j] = 1; fila.push(j); } } }
    let preso = 0; for (let i = 0; i < m.length; i++) if (!m[i] && !visto[i]) { m[i] = 1; preso++; }
    let alt = 0; for (let y = 0; y < ny; y++) { for (let x = 0; x < nx; x++) if (m[y * nx + x]) { alt++; break; } }
    return { m, preso, alt };
  }

  // ---------- cores ----------
  const TURBO = [[48, 18, 59], [65, 69, 171], [70, 117, 237], [57, 162, 252], [27, 207, 212], [36, 236, 166], [97, 252, 108], [164, 252, 59], [209, 232, 52], [243, 198, 58], [254, 155, 45], [243, 99, 21], [217, 56, 6], [177, 25, 1], [122, 4, 3]];
  const cor = (s) => { s = Math.max(0, Math.min(1, s)) * (TURBO.length - 1); const i = Math.min(TURBO.length - 2, Math.floor(s)), f = s - i, a = TURBO[i], b = TURBO[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };

  // ---------- painel ----------
  const css = document.createElement('style');
  css.textContent = `.tnl-fundo{position:fixed;inset:0;background:rgba(20,22,26,.55);z-index:9000;display:flex;align-items:center;justify-content:center;padding:12px}
  .tnl{background:#fff;color:#111;border-radius:14px;max-width:1100px;width:100%;max-height:96vh;overflow:auto;padding:16px 18px;box-shadow:0 20px 60px rgba(0,0,0,.35);font:15px/1.4 'DM Sans',Arial,sans-serif}
  .tnl h3{margin:0 0 4px;font-size:19px}.tnl .tnl-sub{margin:0 0 12px;color:#333;font-size:13.5px}
  .tnl-form{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;margin-bottom:12px}
  .tnl-form label{display:flex;flex-direction:column;font-size:12.5px;font-weight:600;gap:3px;min-width:0}
  .tnl-form select,.tnl-form input{font:inherit;font-size:15px;padding:7px 8px;border:1px solid #bbb;border-radius:8px;min-height:40px;background:#fff;color:#111}
  .tnl-form input[type=number]{width:96px}.tnl-form .tnl-ck{flex-direction:row;align-items:center;gap:6px;min-height:40px}
  .tnl button{font:inherit;font-weight:700;padding:9px 16px;border-radius:9px;border:0;background:#ef7d2c;color:#fff;cursor:pointer;min-height:42px}
  .tnl button.tnl-x{background:#eee;color:#111}.tnl button:disabled{opacity:.5}
  .tnl-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:12px}
  .tnl-cx{border:1px solid #ddd;border-radius:10px;padding:8px}.tnl-cx b{display:block;margin-bottom:4px}
  .tnl-cx canvas{width:100%;display:block;border-radius:6px;background:#f2f2f2}.tnl-cx small{display:block;color:#222;margin-top:4px;font-size:13px}
  .tnl-leg{display:flex;align-items:center;gap:8px;font-size:12.5px;margin:8px 0}.tnl-leg i{flex:1;height:10px;border-radius:5px;background:linear-gradient(90deg,${TURBO.map((c) => `rgb(${c})`).join(',')})}
  .tnl-conc{margin-top:10px;padding:10px 12px;border-radius:10px;background:#fff4ea;border:1px solid #f3c79f;font-size:14.5px}
  .tnl-nota{font-size:12.5px;color:#333;margin-top:10px}`;
  document.head.append(css);

  function abrir() {
    const tm = TM(); const m = tm?.modelo(); if (!m) { alert('Abra ou crie um modelo primeiro (⭐ Exemplo tem o drone).'); return; }
    const outros = tm.modelos().filter((x) => x.id !== m.id);
    const sug = outros.find((x) => /ORION/i.test(x.nome) && x.nome !== m.nome);
    const fundo = document.createElement('div'); fundo.className = 'tnl-fundo';
    fundo.innerHTML = `<div class="tnl" role="dialog" aria-label="Túnel de vento">
      <h3>🌬️ Túnel de vento</h3>
      <p class="tnl-sub">Corta o modelo num plano e sopra ar contra o corte. Rode dois modelos no mesmo túnel para ver qual atrapalha menos o vento.</p>
      <div class="tnl-form">
        <label>Situação<select id="tnlCen">
          <option value="braco">Vento da hélice batendo no braço (drone parado no ar)</option>
          <option value="frente">Voo para frente · corte de lado</option>
          <option value="lado">Vento de lado · corte de frente</option></select></label>
        <label id="tnlLAng">Braço<select id="tnlAng"><option value="45">frente direito</option><option value="135">frente esquerdo</option><option value="225">trás esquerdo</option><option value="315">trás direito</option></select></label>
        <label><span id="tnlLPos">Distância do centro (mm)</span><input id="tnlPos" type="number" step="1" value="45"></label>
        <label>Modelo A<select id="tnlA">${[m, ...outros].map((x) => `<option value="${x.id}">${esc(x.nome)}</option>`).join('')}</select></label>
        <label>Comparar com (B)<select id="tnlB"><option value="">— nenhum —</option>${[m, ...outros].map((x) => `<option value="${x.id}" ${sug && x.id === sug.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
        <label>Precisão<select id="tnlQ"><option value="3000">Rápida</option><option value="6000" selected>Normal</option><option value="10000">Caprichada</option></select></label>
        <label class="tnl-ck"><input id="tnlRef" type="checkbox" checked> Incluir bateria, câmera e motores</label>
        <button type="button" id="tnlIr">▶ Soprar</button><button type="button" class="tnl-x" id="tnlFechar">Fechar</button>
      </div>
      <div class="tnl-leg"><span>ar parado</span><i></i><span>2× a velocidade do vento</span></div>
      <div class="tnl-res" id="tnlRes"></div>
      <div class="tnl-conc" id="tnlConc" hidden></div>
      <p class="tnl-nota">Simulação 2D (Lattice-Boltzmann) no corte escolhido, em escala reduzida de Reynolds. Serve para comparar formas entre si; não dá o tempo de voo, que só o teste de bancada mede. O ar preso dentro de peças fechadas conta como sólido.</p>
    </div>`;
    document.body.append(fundo);
    const $ = (id) => fundo.querySelector('#' + id);
    let trabs = [];
    const fechar = () => { trabs.forEach((w) => w.terminate()); fundo.remove(); };
    $('tnlFechar').onclick = fechar; fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
    const ajusta = () => { const c = $('tnlCen').value; $('tnlLAng').hidden = c !== 'braco';
      $('tnlLPos').textContent = c === 'braco' ? 'Distância do centro (mm)' : c === 'frente' ? 'Corte em X (mm)' : 'Corte em Y (mm)';
      $('tnlPos').value = c === 'braco' ? 45 : 0; };
    $('tnlCen').onchange = ajusta;
    $('tnlIr').onclick = () => {
      trabs.forEach((w) => w.terminate()); trabs = [];
      const cen = { tipo: $('tnlCen').value, pos: +$('tnlPos').value || 0, ang: +$('tnlAng').value };
      const P = plano(cen), comRef = $('tnlRef').checked, passos = +$('tnlQ').value;
      const mods = [$('tnlA').value, $('tnlB').value].filter(Boolean).map((id) => tm.modelos().find((x) => x.id === id)).filter(Boolean);
      const segs = mods.map((mm) => segmentos(corposDoModelo(mm, comRef), P));
      if (segs.some((s) => !s.length)) { $('tnlRes').innerHTML = '<p>O corte não passa por nenhuma peça. Mude a posição do corte.</p>'; return; }
      // mesmo túnel para os dois: mesma escala e mesmo tamanho
      const b = limites(segs.flat()), Du = b[2] - b[0], Dv = b[3] - b[1], Dm = Math.max(Du, Dv, 1);
      const h = Dm / 56, u0 = b[0] - 1.2 * Dm, v0 = b[1] - 2.0 * Dm;   // margens largas: o túnel não aperta o vento
      const nx = Math.round((Du + 3.7 * Dm) / h), ny = Math.round((Dv + 4.0 * Dm) / h);
      const D = { nx, ny, u0, v0, h }, U = 0.06, tau = 0.56;
      $('tnlRes').innerHTML = mods.map((mm, i) => `<div class="tnl-cx"><b>${i ? 'B' : 'A'} · ${esc(mm.nome)}</b><canvas width="${nx}" height="${ny}"></canvas><small id="tnlS${i}">preparando…</small></div>`).join('');
      $('tnlConc').hidden = true; $('tnlIr').disabled = true;
      const fins = [];
      mods.forEach((mm, i) => {
        const { m: sol, preso, alt } = mascara(segs[i], D);
        const cv = $('tnlRes').querySelectorAll('canvas')[i], ctx = cv.getContext('2d'), img = ctx.createImageData(nx, ny);
        const pinta = (vel) => { for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
          const i2 = y * nx + x, o = ((ny - 1 - y) * nx + x) * 4; // v para cima na tela
          const c = sol[i2] ? [40, 42, 46] : cor(vel[i2] / U / 2); img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255; }
          ctx.putImageData(img, 0, 0); ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(10, nx / 40)}px Arial`; ctx.fillText(cen.tipo === "braco" ? "vento da hélice →" : "vento →", 6, Math.max(14, nx / 28)); };
        pinta(new Float32Array(nx * ny));
        const w = trabalhador(); trabs.push(w);
        w.onmessage = (e) => {
          const r = e.data;
          if (r.vel) { pinta(r.vel); $('tnlS' + i).textContent = `simulando… ${Math.round(r.t / passos * 100)}%`; }
          if (r.fim) {
            const cd = r.Fx / (0.5 * U * U * Math.max(1, alt)); // coeficiente de arrasto 2D pela altura que o corte ocupa
            fins[i] = { nome: mm.nome, F: r.Fx, cd, alt: alt * h };
            $('tnlS' + i).textContent = `força de arrasto: ${fmt(r.Fx, 3)} (unidades do túnel) · largura frontal ${fmt(alt * h)} mm · Cd 2D ${fmt(cd, 2)}${preso ? ' · ar preso contado como sólido' : ''}`;
            if (fins.filter(Boolean).length === mods.length) {
              $('tnlIr').disabled = false;
              if (mods.length === 2) {
                const [a, bb] = fins, dif = (bb.F - a.F) / a.F * 100;
                $('tnlConc').hidden = false;
                $('tnlConc').innerHTML = `<b>${esc(bb.nome)}</b> tem ${Math.abs(dif) < 3 ? 'praticamente o mesmo arrasto' : `<b>${fmt(Math.abs(dif), 0)}% ${dif < 0 ? 'menos' : 'mais'} arrasto</b>`} que <b>${esc(a.nome)}</b> neste corte.${cen.tipo === 'braco' ? ' No braço, menos arrasto = menos empuxo da hélice jogado fora.' : ''}`;
              }
            }
          }
        };
        w.postMessage({ nx, ny, solido: sol, U, tau, passos, cada: Math.max(100, Math.round(passos / 40)) });
      });
    };
    ajusta();
  }

  // ---------- botão na barra de vistas da Modelagem 3D ----------
  const poe = () => {
    const bar = TM()?.painel?.querySelector('.mdl-vbar'); if (!bar) return false;
    if (bar.querySelector('[data-tunel]')) return true;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.tunel = '1'; b.textContent = '🌬️ Túnel de vento'; b.title = 'Simular o vento passando pelo modelo';
    b.addEventListener('click', (e) => { e.stopPropagation(); abrir(); }); bar.append(b); return true;
  };
  if (!poe()) { let n = 0; const t = setInterval(() => { if (poe() || ++n > 40) clearInterval(t); }, 250); }
  window.tracoTunel = { abrir, _teste: { corposDoModelo, plano, segmentos, limites, mascara, CODIGO } };
})();
