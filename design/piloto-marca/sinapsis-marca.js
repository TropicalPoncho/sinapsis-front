// <sinapsis-marca nodo="id" tono="claro|oscuro" forma="relleno|contorno">
// Ícono fijo de Sinapsis; la fichita abre con hover, foco o toque. No toca el estilo del sitio que lo aloja.
// ponytail: lee datos de window.SINAPSIS_MUESTRA; en producción pide /api/v1/nodos/:id con caché.
class SinapsisMarca extends HTMLElement {
  static observedAttributes = ['nodo', 'tono', 'forma'];

  connectedCallback() {
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host { display: inline-block; vertical-align: middle; line-height: 0; }
        button { all: unset; cursor: pointer; display: inline-flex; padding: 3px; border-radius: 50%; }
        button:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
        svg { width: 1.4em; height: 1.4em; display: block; }
        .claro { color: #f4efe6; } .oscuro { color: #111; }
        .icono circle { stroke: currentColor; stroke-width: 1.4; }
        .icono .nucleo { fill: var(--rel, currentColor); }
        .icono .rama { fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; }
        .icono .punta { fill: currentColor; stroke: none; }
        .ficha { position: fixed; z-index: 2147483647; width: 240px; padding: 14px 16px; border-radius: 10px;
          background: #0d0f14; color: #e9e6df; font: 13px/1.4 system-ui, sans-serif; box-shadow: 0 10px 30px #0008;
          border: 1px solid #ffffff1f; display: none; text-align: left; }
        .ficha.abierta { display: block; }
        .tipo { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: #8fb8ff; }
        .nombre { font-size: 15px; font-weight: 600; margin: 2px 0 4px; }
        .dato { color: #b9b6ae; font-size: 12px; }
        .vecinos { margin: 8px 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 4px; }
        .vecinos li { font-size: 11px; padding: 2px 7px; border-radius: 99px; background: #ffffff14; }
        a { display: inline-block; margin-top: 10px; color: #8fb8ff; font-size: 12px; text-decoration: none; }
        a:hover { text-decoration: underline; }
        .muestra { margin-top: 8px; font-size: 10px; color: #77746c; }
      </style>
      <button type="button" aria-haspopup="true" aria-expanded="false"></button>
      <div class="ficha" role="dialog"></div>`;
    this.boton = this.shadowRoot.querySelector('button');
    this.ficha = this.shadowRoot.querySelector('.ficha');
    const abrir = () => this.abrir(), cerrar = () => this.cerrar();
    this.addEventListener('mouseenter', abrir);
    this.addEventListener('mouseleave', cerrar);
    this.boton.addEventListener('focus', abrir);
    this.boton.addEventListener('blur', cerrar);
    this.boton.addEventListener('click', () => (this.ficha.classList.contains('abierta') ? cerrar() : abrir()));
    this.addEventListener('keydown', (e) => e.key === 'Escape' && cerrar());
    this.pintar();
  }

  attributeChangedCallback() { if (this.boton) this.pintar(); }

  pintar() {
    const tono = this.getAttribute('tono') === 'oscuro' ? 'oscuro' : 'claro';
    const rel = this.getAttribute('forma') === 'contorno' ? 'none' : 'currentColor';
    const d = window.SINAPSIS_MUESTRA?.[this.getAttribute('nodo')];
    this.boton.className = tono;
    this.boton.setAttribute('aria-label', d ? `Ver ${d.nombre} en Sinapsis` : 'Sinapsis');
    this.boton.style.setProperty('--rel', rel);
    this.boton.innerHTML = `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">
      <path class="rama" d="M12 12 Q8 8 3.5 8.5 M12 12 Q16 8 19 3.5 M12 12 Q17 13 21 15 M12 12 Q11 17 14 21.5 M12 12 Q7 14 3 19"/>
      <circle class="punta" cx="3.5" cy="8.5" r="1.3"/><circle class="punta" cx="19" cy="3.5" r="1.3"/>
      <circle class="punta" cx="21" cy="15" r="1.3"/><circle class="punta" cx="14" cy="21.5" r="1.3"/><circle class="punta" cx="3" cy="19" r="1.3"/>
      <circle class="nucleo" cx="12" cy="12" r="4"/></svg>`;
    this.ficha.innerHTML = d ? `
      <div class="tipo">${d.tipo.toLowerCase() === d.subtipo ? d.tipo : `${d.tipo} · ${d.subtipo}`}</div>
      <div class="nombre">${d.nombre}</div>
      <div class="dato">${d.resumen}${d.obras ? ` · ${d.obras} obras` : ''}${d.colaboradorxs ? ` · ${d.colaboradorxs} colaboradorxs` : ''}</div>
      <ul class="vecinos">${d.vecinos.map((v) => `<li>${v}</li>`).join('')}</ul>
      <a href="#" onclick="return false">Ver en la red →</a>
      <div class="muestra">Datos de muestra del piloto</div>` : '<div class="dato">Nodo sin datos</div>';
  }

  abrir() {
    const r = this.boton.getBoundingClientRect();
    const f = this.ficha;
    f.classList.add('abierta');
    const ancho = f.offsetWidth, alto = f.offsetHeight;
    f.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ancho - 8))}px`;
    f.style.top = `${r.bottom + 6 + alto > innerHeight ? r.top - alto - 6 : r.bottom + 6}px`;
    this.boton.setAttribute('aria-expanded', 'true');
  }

  cerrar() {
    this.ficha.classList.remove('abierta');
    this.boton.setAttribute('aria-expanded', 'false');
  }
}
customElements.define('sinapsis-marca', SinapsisMarca);
