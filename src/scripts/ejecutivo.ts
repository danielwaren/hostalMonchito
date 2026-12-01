// Comportamiento compartido de la portada (/) y la página para empresas (/empresas).
// Cada parte revisa si su sección existe en la página antes de hacer algo.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Flip } from 'gsap/Flip';

gsap.registerPlugin(ScrollTrigger, Flip);

const raiz = document.documentElement;
const $ = <T extends Element = HTMLElement>(s: string, c: ParentNode = document) => c.querySelector(s) as T | null;
const $$ = <T extends Element = HTMLElement>(s: string, c: ParentNode = document) => Array.from(c.querySelectorAll(s)) as T[];
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (n: number) => String(n).padStart(2, '0');

// ── Modo claro / oscuro ──
const temaBtn = $<HTMLButtonElement>('[data-tema-btn]');
if (temaBtn) {
  const sistemaOscuro = matchMedia('(prefers-color-scheme: dark)');
  const temaActual = () => (raiz.dataset.tema as 'claro' | 'oscuro' | undefined) || (sistemaOscuro.matches ? 'oscuro' : 'claro');
  const rotular = () => {
    const oscuro = temaActual() === 'oscuro';
    temaBtn.setAttribute('aria-label', oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    temaBtn.setAttribute('aria-pressed', String(oscuro));
  };
  temaBtn.addEventListener('click', () => {
    const nuevo = temaActual() === 'oscuro' ? 'claro' : 'oscuro';
    raiz.dataset.tema = nuevo;
    try { localStorage.setItem('monchito-tema', nuevo); } catch {}
    rotular();
  });
  sistemaOscuro.addEventListener('change', rotular);
  rotular();
}

// ── Cabecera: transparente sobre la portada, sólida al bajar ──
const cab = $('[data-cab]');
if (cab) {
  let pendiente = false;
  const revisar = () => { cab.classList.toggle('es-solida', scrollY > 60); pendiente = false; };
  addEventListener('scroll', () => { if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); } }, { passive: true });
  revisar();
}

// ── Menú del teléfono ──
const menuBtn = $<HTMLButtonElement>('[data-menu-btn]');
const menu = $('[data-menu]');
if (menuBtn && menu) {
  const abrir = (si: boolean) => {
    menuBtn.setAttribute('aria-expanded', String(si));
    menu.hidden = !si;
    raiz.classList.toggle('e-menu-abierto', si);
    document.body.style.overflow = si ? 'hidden' : '';
  };
  menuBtn.addEventListener('click', () => abrir(menu.hidden));
  menu.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) abrir(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { abrir(false); menuBtn.focus(); } });
}

// ── Carruseles (portada, bloques foto + texto, opiniones) ──
function carrusel(caja: HTMLElement) {
  const diapos = $$('[data-diapo]', caja);
  if (diapos.length < 2) return;
  const n = $('[data-n]', caja);
  const titulo = $('[data-titulo-actual]', caja);
  const progreso = $('[data-progreso]', caja);
  const pausaBtn = $<HTMLButtonElement>('[data-pausa]', caja);
  const intervalo = Number(caja.dataset.auto || 0);
  const esPortada = caja.classList.contains('e-hero');
  let actual = 0;
  let enPausa = calma || !intervalo;
  let reloj: gsap.core.Tween | null = null;

  const zoom = (d: HTMLElement) => {
    const img = $('img', d);
    if (esPortada && img && !calma) gsap.fromTo(img, { scale: 1.08 }, { scale: 1, duration: 8, ease: 'none', overwrite: true });
  };
  const programar = () => {
    reloj?.kill();
    if (progreso) gsap.set(progreso, { scaleX: 0 });
    if (enPausa) return;
    reloj = gsap.to(progreso || {}, { scaleX: 1, duration: intervalo / 1000, ease: 'none', onComplete: () => ir(actual + 1) });
  };
  const ir = (destino: number) => {
    const antes = diapos[actual];
    actual = (destino + diapos.length) % diapos.length;
    const ahora = diapos[actual];
    if (n) n.textContent = pad(actual + 1);
    if (titulo) titulo.textContent = ahora.dataset.titulo || '';
    if (antes !== ahora) {
      if (calma) {
        antes.classList.remove('es-activa');
        ahora.classList.add('es-activa');
      } else {
        gsap.set(antes, { zIndex: 1 });
        gsap.set(ahora, { zIndex: 2, autoAlpha: 0 });
        ahora.classList.add('es-activa');
        gsap.to(ahora, {
          autoAlpha: 1, duration: esPortada ? 1.4 : 0.9, ease: 'power2.inOut',
          onComplete: () => { antes.classList.remove('es-activa'); gsap.set(antes, { autoAlpha: 0, zIndex: 0 }); },
        });
        zoom(ahora);
      }
    }
    programar();
  };
  $('[data-prev]', caja)?.addEventListener('click', () => ir(actual - 1));
  $('[data-next]', caja)?.addEventListener('click', () => ir(actual + 1));
  if (pausaBtn) {
    if (enPausa) pausaBtn.setAttribute('aria-pressed', 'true');
    pausaBtn.addEventListener('click', () => {
      enPausa = !enPausa;
      pausaBtn.setAttribute('aria-pressed', String(enPausa));
      pausaBtn.setAttribute('aria-label', enPausa ? 'Reanudar fotos' : 'Pausar fotos');
      programar();
    });
  }
  let x0 = 0;
  caja.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  caja.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 45) ir(actual + (dx < 0 ? 1 : -1));
  }, { passive: true });
  // El automático solo corre cuando el carrusel está a la vista.
  if (intervalo && !calma) {
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (!enPausa) programar(); } else reloj?.pause();
    }).observe(caja);
  }
  zoom(diapos[0]);
  programar();
}
$$('[data-carrusel]').forEach(carrusel);

// ── Clima de Puerto Cisnes (Open-Meteo, sin clave) ──
const ICONO: Record<string, string> = {
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  parcial: '<path d="M8 2.5v1.5M3 7.5h1.5M4.5 4l1 1M11.5 4l-1 1"/><path d="M5.2 10.2A3.5 3.5 0 0 1 11 6.6"/><path d="M9 20h9a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.8 12.1 4 4 0 0 0 9 20z"/>',
  nube: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z"/>',
  neblina: '<path d="M7 11h10a4 4 0 0 0 .6-7.95"/><path d="M4 14h16M3 17.5h18M6 21h12"/>',
  lluvia: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/>',
  nieve: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M8 18.5h.01M12 20.5h.01M16 18.5h.01M10 22h.01M14 22h.01" stroke-width="2.4"/>',
  tormenta: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 6.1 4.5 4.5 0 0 0 7 15z"/><path d="M12.5 15l-2.5 3.5h3.5l-2.5 3.5"/>',
};
const leerCodigo = (c: number): [string, string] => {
  if (c === 0) return ['sol', 'Despejado'];
  if (c === 1) return ['parcial', 'Mayormente despejado'];
  if (c === 2) return ['parcial', 'Parcialmente nublado'];
  if (c === 3) return ['nube', 'Nublado'];
  if (c === 45 || c === 48) return ['neblina', 'Neblina'];
  if (c >= 51 && c <= 57) return ['lluvia', 'Llovizna'];
  if (c === 61 || c === 80) return ['lluvia', 'Lluvia débil'];
  if (c === 63 || c === 81) return ['lluvia', 'Lluvia'];
  if (c === 65 || c === 82) return ['lluvia', 'Lluvia intensa'];
  if (c === 66 || c === 67) return ['lluvia', 'Lluvia helada'];
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return ['nieve', 'Nieve'];
  if (c >= 95) return ['tormenta', 'Tormenta'];
  return ['nube', 'Variable'];
};
const clima = $('[data-clima]');
if (clima) {
  const cargar = () => {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=-44.725&longitude=-72.755'
      + '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
      + '&timezone=America%2FSantiago&forecast_days=4&wind_speed_unit=kmh';
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        const c = d.current;
        const [tipo, texto] = leerCodigo(c.weather_code);
        $('[data-clima-ico]', clima)!.innerHTML = ICONO[tipo];
        $('[data-clima-temp]', clima)!.textContent = String(Math.round(c.temperature_2m));
        $('[data-clima-desc]', clima)!.textContent = texto;
        $('[data-clima-viento]', clima)!.textContent = `${Math.round(c.wind_speed_10m)} km/h`;
        $('[data-clima-humedad]', clima)!.textContent = `${Math.round(c.relative_humidity_2m)} %`;
        const hora = new Date(c.time + ':00').toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        $('[data-clima-hora]', clima)!.textContent = `Actualizado ${hora}`;
        const dias = (d.daily.time as string[]).slice(1, 4).map((fecha, i) => {
          const k = i + 1;
          const [t, desc] = leerCodigo(d.daily.weather_code[k]);
          const nombre = new Date(fecha + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short' }).replace('.', '');
          const lluvia = d.daily.precipitation_probability_max?.[k];
          return `<li><span class="e-dia-nombre">${nombre}</span><svg viewBox="0 0 24 24" role="img" aria-label="${desc}">${ICONO[t]}</svg>`
            + `<span>${Math.round(d.daily.temperature_2m_max[k])}° / ${Math.round(d.daily.temperature_2m_min[k])}°</span>`
            + (lluvia != null ? `<span class="e-dia-lluvia">Lluvia ${lluvia} %</span>` : '') + '</li>';
        });
        $('[data-clima-dias]', clima)!.innerHTML = dias.join('');
      })
      .catch(() => {
        $('[data-clima-desc]', clima)!.textContent = 'El clima no está disponible en este momento.';
      });
  };
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { cargar(); o.disconnect(); } }, { rootMargin: '400px 0px' }).observe(clima);
}

// ── Galería: filtros con Flip, "ver todas" y visor ──
const grilla = $('[data-grilla]');
if (grilla) {
  const items = $$('.e-g-item', grilla);
  const filtrosBtns = $$<HTMLButtonElement>('[data-filtro]');
  const verMas = $<HTMLButtonElement>('[data-ver-mas]');
  let filtro = 'todo';
  let completa = !verMas;
  const aplicar = () => {
    const estado = Flip.getState(items);
    items.forEach((it) => {
      it.hidden = !(filtro === 'todo' ? (completa || !('extra' in it.dataset)) : it.dataset.cat === filtro);
    });
    if (verMas) verMas.parentElement!.hidden = filtro !== 'todo' || completa;
    if (calma) return;
    Flip.from(estado, {
      duration: 0.7, ease: 'power3.inOut', absolute: true, scale: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'power2.out' }),
      onLeave: (els) => gsap.to(els, { opacity: 0, duration: 0.3 }),
      onComplete: () => ScrollTrigger.refresh(),
    });
  };
  filtrosBtns.forEach((b) => b.addEventListener('click', () => {
    filtro = b.dataset.filtro || 'todo';
    filtrosBtns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    aplicar();
  }));
  verMas?.addEventListener('click', () => { completa = true; aplicar(); });

  const visor = $<HTMLDialogElement>('[data-visor]');
  if (visor) {
    const visorImg = $<HTMLImageElement>('[data-visor-img]', visor)!;
    const visorPie = $('[data-visor-pie]', visor)!;
    let abierto = -1;
    const visibles = () => $$<HTMLButtonElement>('.e-g-item:not([hidden]) [data-abrir]', grilla);
    const mostrar = (btn: HTMLButtonElement) => {
      abierto = visibles().indexOf(btn);
      visorImg.src = btn.dataset.grande || '';
      visorImg.alt = btn.dataset.alt || '';
      visorPie.textContent = btn.dataset.alt || '';
      if (!calma) gsap.fromTo(visorImg, { opacity: 0, scale: 0.98 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power2.out' });
    };
    const mover = (d: number) => {
      const lista = visibles();
      if (lista.length) mostrar(lista[(abierto + d + lista.length) % lista.length]);
    };
    grilla.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>('[data-abrir]');
      if (!btn) return;
      mostrar(btn);
      visor.showModal();
    });
    $('[data-visor-cerrar]', visor)!.addEventListener('click', () => visor.close());
    $('[data-visor-prev]', visor)!.addEventListener('click', () => mover(-1));
    $('[data-visor-next]', visor)!.addEventListener('click', () => mover(1));
    visor.addEventListener('click', (e) => { if (e.target === visor) visor.close(); });
    visor.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') mover(-1);
      if (e.key === 'ArrowRight') mover(1);
    });
  }
}

// ── Entradas suaves al bajar (el contenido ya es visible sin JS) ──
if (!calma) {
  gsap.from('.e-hero-txt > *', { y: 24, opacity: 0, duration: 1.4, ease: 'power3.out', stagger: 0.15, delay: 0.2 });
  $$('.e-aparece').forEach((el) => {
    gsap.from(el, { y: 28, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });
  $$('.e-aparece-foto').forEach((el) => {
    gsap.from(el, { y: 50, scale: 0.97, opacity: 0, duration: 1.4, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });
  if ($('.e-entorno-foto')) gsap.fromTo('.e-entorno-foto', { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: '.e-entorno', start: 'top bottom', end: 'bottom top', scrub: true } });
  if ($('.e-empresas-fondo')) gsap.fromTo('.e-empresas-fondo', { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: '.e-empresas', start: 'top bottom', end: 'bottom top', scrub: true } });
  addEventListener('load', () => ScrollTrigger.refresh());
}
