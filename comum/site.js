// Monta o menu fixo e a busca em todas as páginas. Não precisa mexer aqui.
(() => {
const RAIZ = new URL('../', document.currentScript.src).href;
const daqui = document.body.dataset.pasta;
const conteudo = document.getElementById('conteudo');

// Aberta por dentro da busca: a página só entrega o seu texto.
if (window !== top && location.hash === '#leitor') {
  parent.postMessage({leitor: daqui, texto: conteudo.innerText}, '*');
  return;
}

const cria = (tag, props = {}, ...filhos) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
};
const link = (pasta, q, n) => RAIZ + (pasta ? encodeURIComponent(pasta) + '/' : '') + 'index.html' +
  (q ? '?' + new URLSearchParams({busca: q, n}) : '');

/* ---------- menu ---------- */
const busca = cria('input', {id: 'busca', type: 'search', placeholder: 'Buscar em tudo', autocomplete: 'off'});
busca.setAttribute('aria-label', 'Buscar em todas as pastas');
const abrir = cria('button', {id: 'abrir', type: 'button'}, 'Pastas');
abrir.setAttribute('aria-expanded', 'false');
const lista = cria('ul', {id: 'lista'}, ...[{pasta: '', nome: 'Início'}, ...PASTAS].map(p => {
  const a = cria('a', {href: link(p.pasta)}, p.nome);
  if (p.pasta === daqui) a.setAttribute('aria-current', 'page');
  return cria('li', {}, a);
}));
const menu = cria('nav', {id: 'menu'}, cria('div', {id: 'topo'}, busca, abrir), lista);
menu.setAttribute('aria-label', 'Pastas');
const menuAberto = sim => { menu.classList.toggle('aberto', sim); abrir.setAttribute('aria-expanded', sim); };
abrir.onclick = () => menuAberto(!menu.classList.contains('aberto'));

const nome = PASTAS.find(p => p.pasta === daqui)?.nome ?? 'Minhas Pastas';
document.title = nome;
const folha = cria('div', {id: 'folha'}, cria('h1', {id: 'titulo'}, nome));
const resultados = cria('div', {id: 'resultados', hidden: true});
resultados.setAttribute('aria-live', 'polite');
document.body.prepend(menu, cria('div', {id: 'area'}, folha, resultados));
folha.append(conteudo);
lista.querySelector('[aria-current]')?.scrollIntoView({block: 'nearest'});
document.getElementById('grade')?.append(...PASTAS.map(p => cria('li', {}, cria('a', {href: link(p.pasta)}, p.nome))));

/* ---------- leitura das pastas (funciona também sem internet) ---------- */
const textos = new Map(), leitores = new Map();
let lendo = false, prazo = false;
addEventListener('message', e => {
  const p = leitores.get(e.source);
  if (!p || typeof e.data?.texto !== 'string') return;
  textos.set(p, e.data.texto);
  buscar();
});
function lerPastas() {
  if (lendo) return;
  lendo = true;
  for (const {pasta} of PASTAS) {
    const f = cria('iframe', {className: 'leitor', src: link(pasta) + '#leitor', tabIndex: -1});
    f.setAttribute('aria-hidden', 'true');
    document.body.append(f);
    leitores.set(f.contentWindow, pasta);
  }
  setTimeout(() => { prazo = true; buscar(); }, 8000);
}

/* ---------- busca: ignora acentos e maiúsculas ---------- */
// mantém o mesmo comprimento, para as posições baterem com o texto original
const simples = s => s.replace(/\s/g, ' ').replace(/[^\x00-\x7f]/g, c => c.normalize('NFD')[0]).replace(/[A-Z]/g, c => c.toLowerCase());
const preparar = q => simples(q.normalize('NFC').trim()).replace(/ +/g, ' ');

function posicoes(texto, termos) {
  const t = simples(texto), r = [];
  for (const termo of termos)
    for (let i = t.indexOf(termo); i >= 0; i = t.indexOf(termo, i + termo.length)) r.push([i, i + termo.length]);
  r.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let fim = 0;
  return r.filter(([a, b]) => a >= fim && (fim = b));
}
function marcar(texto, pos, de = 0, ate = texto.length) {
  const nos = []; let i = de;
  for (const [a, b] of pos) {
    if (a < de || b > ate) continue;
    nos.push(texto.slice(i, a), cria('mark', {}, texto.slice(a, b))); i = b;
  }
  return [...nos, texto.slice(i, ate)];
}

function buscar() {
  const q = preparar(busca.value);
  resultados.hidden = !q; folha.hidden = !!q;
  if (!q) return;
  lerPastas(); menuAberto(false);
  const palavras = [...new Set(q.split(' '))], blocos = [];
  let total = 0;
  for (const p of PASTAS) {
    const texto = textos.get(p.pasta) ?? '', tudo = simples(p.nome + '\n' + texto);
    if (!palavras.every(w => tudo.includes(w))) continue;
    const termos = tudo.includes(q) ? [q] : palavras;
    const noNome = posicoes(p.nome, termos), noTexto = posicoes(texto, termos);
    total += noNome.length + noTexto.length;
    const s = cria('section', {}, cria('h2', {}, ...marcar(p.nome, noNome)));
    if (!noTexto.length) s.append(cria('a', {href: link(p.pasta)}, 'Abrir pasta'));
    let coberto = -1;
    noTexto.forEach(([a, b], n) => {
      if (b <= coberto) return;
      const de = Math.max(0, a - 60), ate = coberto = Math.min(texto.length, b + 100);
      s.append(cria('a', {href: link(p.pasta, q, n)}, de ? '… ' : '', ...marcar(texto, noTexto, de, ate), ate < texto.length ? ' …' : ''));
    });
    blocos.push(s);
  }
  const faltam = PASTAS.filter(p => !textos.has(p.pasta));
  const h = cria('h1', {}, blocos.length
    ? `${total} ${total === 1 ? 'resultado' : 'resultados'} em ${blocos.length} ${blocos.length === 1 ? 'pasta' : 'pastas'}`
    : faltam.length && !prazo ? 'Procurando nas pastas…' : 'Nada encontrado. Tente outra palavra.');
  resultados.replaceChildren(h, ...blocos);
  if (prazo && faltam.length) resultados.append(cria('p', {}, 'Não foi possível ler: ' + faltam.map(p => p.nome).join(', ') +
    '. Confira se o nome da pasta é igual ao da lista em comum/pastas.js.'));
}
busca.onfocus = lerPastas;
busca.oninput = () => { buscar(); scrollTo(0, 0); };

/* ---------- destaque ao chegar por um resultado ---------- */
const chegada = new URLSearchParams(location.search), q = preparar(chegada.get('busca') ?? '');
if (q) {
  const nos = [], w = document.createTreeWalker(conteudo, NodeFilter.SHOW_TEXT,
    n => n.parentElement.closest('script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
  while (w.nextNode()) nos.push(w.currentNode);
  const texto = nos.map(n => n.data).join('');
  const pos = posicoes(texto, simples(texto).includes(q) ? [q] : q.split(' '));
  const primeiros = []; let base = 0;
  for (const no of nos) {
    const t = no.data, trechos = [], donos = [];
    pos.forEach(([a, b], n) => {
      const de = Math.max(a - base, 0), ate = Math.min(b - base, t.length);
      if (de < ate) { trechos.push([de, ate]); donos.push(n); }
    });
    if (trechos.length) {
      const novos = marcar(t, trechos);
      novos.filter(x => x instanceof Element).forEach((m, i) => primeiros[donos[i]] ??= m);
      no.replaceWith(...novos);
    }
    base += t.length;
  }
  (primeiros[+chegada.get('n')] ?? primeiros[0])?.scrollIntoView({block: 'center'});
}
})();
