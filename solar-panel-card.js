{ // bloc isolé
/*
 * Solar Panel Card — carte Home Assistant de suivi de production et de rendement solaire
 * Style verre, thème clair/sombre automatique, éditeur visuel, en français.
 * Auteur : Johan854 — Licence MIT
 */

const SPC_VERSION = "1.3.0";

/* === NUANCE COMMUNE v2 (cartes Johan854) === */
const GV_NUANCES = [["braise", "Braise (rouge)", "#e0524f"], ["ocean", "Océan (bleu)", "#2f8fd8"], ["lagon", "Lagon (turquoise)", "#1fb5a8"], ["foret", "Forêt (vert)", "#3fae5a"], ["lavande", "Lavande (violet)", "#8a63d8"], ["framboise", "Framboise (rose)", "#e05597"], ["ambre", "Ambre (orange)", "#e8902c"], ["ardoise", "Ardoise (neutre)", "#7d8595"]];
const GV_DEFAULTS = { nuance: "theme", intensite: 1 };
const gvAccent = (c) => {
  const p = c && c.nuance_perso;
  if (c && c.nuance === "perso") {
    if (Array.isArray(p) && p.length === 3) return "#" + p.map((v) => Math.max(0, Math.min(255, Math.round(+v || 0))).toString(16).padStart(2, "0")).join("");
    if (typeof p === "string" && /^#?[0-9a-f]{6}$/i.test(p.trim())) return "#" + p.trim().replace("#", "");
  }
  const n = GV_NUANCES.find((x) => x[0] === (c && c.nuance));
  return n ? n[2] : "var(--carte-nuance)";
};
const gvStyle = (c, dark) => {
  const i = Number(c && c.intensite), ai = Number.isFinite(i) ? Math.max(0, Math.min(2, i)) : 1;
  const m = (pct, base) => `color-mix(in srgb,var(--acc-ui) ${+(pct * ai).toFixed(1)}%,${base})`;
  const bg = dark ? `linear-gradient(160deg,${m(5, "#1b1e32")} 0%,${m(11, "#1f1b2c")} 55%,${m(22, "#1c1620")} 100%)`
    : `linear-gradient(160deg,${m(2, "#f8f9fd")} 0%,${m(5, "#eef1f8")} 55%,${m(11, "#f8f8fa")} 100%)`;
  return `--acc-ui:${gvAccent(c)};--g-bg-x:${bg};--acc-ui-x:color-mix(in srgb,var(--acc-ui) ${dark ? "80%,#fff" : "82%,#000"})`;
};
const GV_FIELDS = [
  { name: "nuance", selector: { select: { mode: "dropdown", options: [{ value: "theme", label: "Selon le thème (couleurs d'origine)" }, ...GV_NUANCES.map((n) => ({ value: n[0], label: n[1] })), { value: "perso", label: "Personnalisée" }] } } },
  { name: "nuance_perso", selector: { color_rgb: {} } },
  { name: "intensite", selector: { number: { min: 0, max: 2, step: 0.1, mode: "slider" } } }];
const GV_LABELS = { nuance: "Nuance de couleur", nuance_perso: "Couleur personnalisée (nuance « Personnalisée »)", intensite: "Intensité de la nuance" };
/* === FIN NUANCE COMMUNE === */

const SPC_DEFAULT_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa9e6"/><stop offset="1" stop-color="#bfe3ff"/></linearGradient>
<linearGradient id="pv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d3557"/><stop offset="1" stop-color="#274c77"/></linearGradient>
</defs>
<rect width="400" height="200" fill="url(#sky)"/>
<circle cx="330" cy="45" r="24" fill="#ffd166"/>
<rect y="160" width="400" height="40" fill="#7fb069"/>
<g transform="translate(70 70) skewX(-18)">
${Array.from({ length: 3 }, (_, r) =>
  Array.from({ length: 6 }, (_, c) =>
    `<rect x="${c * 42}" y="${r * 28}" width="40" height="26" fill="url(#pv)" stroke="#a8c5e6" stroke-width="1"/>`
  ).join("")
).join("")}
</g>
<rect x="95" y="155" width="6" height="12" fill="#666"/><rect x="300" y="155" width="6" height="12" fill="#666"/>
</svg>`);

const spcFmt = (v, d = 0) =>
  v === null || v === undefined || isNaN(v)
    ? "—"
    : Number(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });

const spcEsc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

class SolarPanelCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("solar-panel-card-editor");
  }

  static getStubConfig() {
    return {
      title: "Production solaire",
      image: "/local/image/panneaux.png",
      theme: "auto",
      ...GV_DEFAULTS,
      power: "sensor.esp_tableau_production_solaire_puissance",
      peak_power: 1440,
      irradiance: "sensor.irradiance_estimee",
      energy_today: "sensor.solaire_energie_jour",
      pr_now: "sensor.taux_de_performance_solaire_instantane",
      pr_today: "sensor.taux_de_performance_solaire_du_jour",
      forecast_power: "sensor.power_production_now_3",
      expected_power: "sensor.production_attendue_sonde",
      realisation_now: "sensor.realisation_solaire_instantanee",
      realisation_today: "sensor.realisation_solaire_du_jour",
      show_chart: true,
      chart_hours: 24,
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._html = "";
    this._chart = "";
    this._lastFetch = 0;
    this._shadowClick = this._onClick.bind(this);
  }

  setConfig(config) {
    if (!config.power && !(Array.isArray(config.ilots) && config.ilots.length)) {
      throw new Error("Indique au moins une entité « power » ou un îlot");
    }
    this._config = { theme: "auto", ...GV_DEFAULTS, show_chart: true, chart_hours: 24, pr_good: 75, pr_warn: 60, fc_good: 90, fc_warn: 70, ...config };
    this._lastFetch = 0;
    this._chart = "";
    this._html = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
    this._maybeFetch();
  }

  getCardSize() {
    return 7;
  }

  connectedCallback() {
    this.shadowRoot.addEventListener("click", this._shadowClick);
    this._timer = setInterval(() => this._maybeFetch(true), 60000);
  }

  disconnectedCallback() {
    this.shadowRoot.removeEventListener("click", this._shadowClick);
    clearInterval(this._timer);
  }

  /* ---------- lecture des entités ---------- */

  _num(eid) {
    if (!eid || !this._hass) return null;
    if (typeof eid === "number") return eid;
    const st = this._hass.states[eid];
    if (!st) return null;
    const v = parseFloat(st.state);
    return isNaN(v) ? null : v;
  }

  _peak(p) {
    if (p === undefined || p === null || p === "") return null;
    if (typeof p === "number") return p;
    const n = parseFloat(p);
    if (!isNaN(n) && /^[\d.,\s]+$/.test(String(p))) return n;
    return this._num(p);
  }

  _ilots() {
    const c = this._config;
    if (Array.isArray(c.ilots) && c.ilots.length) {
      return c.ilots.map((i, idx) => ({
        name: i.name || `Îlot ${idx + 1}`,
        image: i.image,
        power: i.power,
        irradiance: i.irradiance || c.irradiance,
        temperature: i.temperature,
        peak: this._peak(i.peak_power),
      }));
    }
    return [];
  }

  _isDark() {
    const t = this._config.theme;
    if (t === "dark" || t === "sombre") return true;
    if (t === "light" || t === "clair") return false;
    if (this._hass?.themes && typeof this._hass.themes.darkMode === "boolean") return this._hass.themes.darkMode;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  _pr(p, peak, g) {
    if (p === null || !peak || g === null || g < 80) return null;
    return (p / (peak * g / 1000)) * 100;
  }

  _prClass(pr, good = this._config.pr_good, warn = this._config.pr_warn) {
    if (pr === null || pr === undefined) return "na";
    if (pr >= good) return "good";
    if (pr >= warn) return "warn";
    return "bad";
  }

  _fcClass(v) {
    return this._prClass(v, this._config.fc_good, this._config.fc_warn);
  }

  _gauge(title, val, warn, good, naText) {
    const cls = this._prClass(val, good, warn);
    const label = { good: "Bon", warn: "À surveiller", bad: "Anormal", na: naText }[cls];
    const pos = val === null ? null : Math.max(0, Math.min(100, val));
    return `<div class="gt">${title}</div>
    <div class="gauge" style="background:linear-gradient(90deg,var(--spc-bad) 0%,var(--spc-bad) ${warn}%,var(--spc-warn) ${warn}%,var(--spc-warn) ${good}%,var(--spc-good) ${good}%,var(--spc-good) 100%)">${pos !== null ? `<b style="left:${pos}%"></b>` : ""}</div>
    <div class="gl"><span>Anormal &lt; ${warn} %</span><b>${val !== null ? `${spcFmt(val)} % — ${label}` : label}</b><span>Bon ≥ ${good} %</span></div>`;
  }

  _prLabel(pr) {
    return { good: "Bon", warn: "À surveiller", bad: "Anormal", na: "Pas assez de soleil" }[this._prClass(pr)];
  }

  /* ---------- historique pour le graphique ---------- */

  async _maybeFetch(force = false) {
    const c = this._config;
    if (!this._hass || !c || !c.show_chart || !this._hass.callWS) return;
    const now = Date.now();
    if (now - this._lastFetch < 5 * 60000) return;
    this._lastFetch = now;

    const ilots = this._ilots();
    const powerIds = c.power ? [c.power] : ilots.map((i) => i.power).filter(Boolean);
    const irrId = c.irradiance || (ilots[0] && ilots[0].irradiance);
    const showIrr = c.expected_power ? !!c.chart_irradiance : true;
    const ids = [...new Set([...powerIds, showIrr ? irrId : null, c.forecast_power, c.expected_power].filter(Boolean))];
    if (!ids.length) return;

    const hours = Number(c.chart_hours) || 24;
    const start = new Date(now - hours * 3600000);
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        end_time: new Date(now).toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      this._buildChart(res, powerIds, showIrr ? irrId : null, start.getTime(), now, c.forecast_power, c.expected_power);
      this._html = "";
      this._render();
    } catch (e) {
      console.warn("solar-panel-card : historique indisponible", e);
    }
  }

  _series(raw, t0, t1, n) {
    const pts = (raw || [])
      .map((p) => ({
        t: p.lu !== undefined ? p.lu * 1000 : Date.parse(p.last_updated || p.last_changed),
        v: parseFloat(p.s !== undefined ? p.s : p.state),
      }))
      .filter((p) => !isNaN(p.t))
      .sort((a, b) => a.t - b.t);
    const out = [];
    let j = 0;
    let last = null;
    const step = (t1 - t0) / n;
    for (let k = 0; k < n; k++) {
      const tEnd = t0 + (k + 1) * step;
      let sum = 0;
      let cnt = 0;
      while (j < pts.length && pts[j].t <= tEnd) {
        if (!isNaN(pts[j].v)) {
          last = pts[j].v;
          sum += last;
          cnt++;
        }
        j++;
      }
      out.push(cnt ? sum / cnt : last);
    }
    return out;
  }

  _buildChart(res, powerIds, irrId, t0, t1, fcId, expId) {
    const n = 96;
    const sums = new Array(n).fill(null);
    powerIds.forEach((id) => {
      const s = this._series(res[id], t0, t1, n);
      s.forEach((v, k) => {
        if (v !== null) sums[k] = (sums[k] || 0) + v;
      });
    });
    const irr = irrId ? this._series(res[irrId], t0, t1, n) : [];
    const fc = fcId ? this._series(res[fcId], t0, t1, n) : [];
    const ex = expId ? this._series(res[expId], t0, t1, n) : [];

    const W = 320, H = 120, L = 30, R = 34, T = 8, B = 18;
    const iw = W - L - R, ih = H - T - B;
    const maxP = Math.max(50, ...sums.filter((v) => v !== null), ...fc.filter((v) => v !== null), ...ex.filter((v) => v !== null)) * 1.1;
    const maxG = Math.max(100, ...irr.filter((v) => v !== null)) * 1.1;
    const x = (k) => L + (k / (n - 1)) * iw;
    const yP = (v) => T + ih - (v / maxP) * ih;
    const yG = (v) => T + ih - (v / maxG) * ih;

    let area = "";
    let line = "";
    sums.forEach((v, k) => {
      const vv = v === null ? 0 : v;
      line += `${k ? "L" : "M"}${x(k).toFixed(1)},${yP(vv).toFixed(1)}`;
    });
    area = `${line}L${x(n - 1).toFixed(1)},${T + ih}L${x(0).toFixed(1)},${T + ih}Z`;

    let gline = "";
    let started = false;
    irr.forEach((v, k) => {
      if (v === null) return;
      gline += `${started ? "L" : "M"}${x(k).toFixed(1)},${yG(v).toFixed(1)}`;
      started = true;
    });

    let fline = "";
    let fstarted = false;
    fc.forEach((v, k) => {
      if (v === null) return;
      fline += `${fstarted ? "L" : "M"}${x(k).toFixed(1)},${yP(v).toFixed(1)}`;
      fstarted = true;
    });

    let eline = "";
    let estarted = false;
    ex.forEach((v, k) => {
      if (v === null) return;
      eline += `${estarted ? "L" : "M"}${x(k).toFixed(1)},${yP(v).toFixed(1)}`;
      estarted = true;
    });

    let ticks = "";
    const hours = (t1 - t0) / 3600000;
    const every = hours > 36 ? 12 : 6;
    const first = new Date(t0);
    first.setMinutes(0, 0, 0);
    for (let t = first.getTime() + 3600000; t < t1; t += 3600000) {
      const d = new Date(t);
      if (d.getHours() % every) continue;
      const xx = L + ((t - t0) / (t1 - t0)) * iw;
      ticks += `<line x1="${xx}" x2="${xx}" y1="${T}" y2="${T + ih}" class="grid"/><text x="${xx}" y="${H - 4}" class="ax" text-anchor="middle">${d.getHours()}h</text>`;
    }

    this._chart = `
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart">
  <defs><linearGradient id="spcg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="var(--ac)" stop-opacity=".55"/>
    <stop offset="1" stop-color="var(--ac)" stop-opacity="0"/></linearGradient></defs>
  ${ticks}
  <line x1="${L}" x2="${L + iw}" y1="${T + ih}" y2="${T + ih}" class="grid"/>
  <text x="${L - 4}" y="${T + 8}" class="ax" text-anchor="end">${spcFmt(maxP / 1.1)}</text>
  <text x="${L - 4}" y="${T + ih}" class="ax" text-anchor="end">0</text>
  ${irrId ? `<text x="${L + iw + 4}" y="${T + 8}" class="ax">${spcFmt(maxG / 1.1)}</text>` : ""}
  <path d="${area}" fill="url(#spcg)"/>
  <path d="${line}" fill="none" stroke="var(--ac)" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
  ${fline ? `<path d="${fline}" fill="none" stroke="var(--tx)" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="1 3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` : ""}
  ${eline ? `<path d="${eline}" fill="none" stroke="var(--spc-good)" stroke-width="1.5" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/>` : ""}
  ${gline ? `<path d="${gline}" fill="none" stroke="var(--mu)" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` : ""}
</svg>`;
  }

  /* ---------- interactions ---------- */

  _onClick(ev) {
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.entity);
    if (!el) return;
    const e = new Event("hass-more-info", { bubbles: true, composed: true });
    e.detail = { entityId: el.dataset.entity };
    this.dispatchEvent(e);
  }

  /* ---------- rendu ---------- */

  _tile(icon, label, value, unit, entity, cls = "") {
    return `<div class="tile ${cls}" ${entity && typeof entity === "string" ? `data-entity="${spcEsc(entity)}"` : ""}>
      <ha-icon icon="${icon}"></ha-icon>
      <div class="tv">${value}<span>${unit}</span></div>
      <div class="tl">${label}</div>
    </div>`;
  }

  _render() {
    if (!this._config || !this._hass) return;
    const c = this._config;
    const h = this._hass;
    const dark = this._isDark();

    const ilots = this._ilots();
    let power = this._num(c.power);
    if (power === null && ilots.length) {
      const vals = ilots.map((i) => this._num(i.power)).filter((v) => v !== null);
      power = vals.length ? vals.reduce((a, b) => a + b, 0) : null;
    }
    let peak = this._peak(c.peak_power);
    if (!peak && ilots.length) peak = ilots.reduce((a, i) => a + (i.peak || 0), 0) || null;

    const irrId = c.irradiance || (ilots[0] && ilots[0].irradiance);
    const irr = this._num(irrId);
    const temp = this._num(c.temperature);
    const energy = this._num(c.energy_today);
    const prNow = c.pr_now ? this._num(c.pr_now) : this._pr(power, peak, irr);
    const prDay = this._num(c.pr_today);
    const pct = power !== null && peak ? Math.min(100, (power / peak) * 100) : null;

    const sun = h.states["sun.sun"];
    const night = sun && sun.state === "below_horizon";
    let status, statusCls;
    if (power === null) { status = "Indisponible"; statusCls = "na"; }
    else if (power <= 1) { status = night ? "Nuit" : "À l'arrêt"; statusCls = "off"; }
    else if (pct !== null && pct < 5) { status = "Faible production"; statusCls = "warn"; }
    else { status = "En production"; statusCls = "good"; }

    const prRef = prDay !== null ? prDay : prNow;
    const fcNowP = this._num(c.forecast_power);
    const reNow = c.realisation_now ? this._num(c.realisation_now) : power !== null && fcNowP >= 30 ? (power / fcNowP) * 100 : null;
    const reDay = this._num(c.realisation_today);
    const reRef = reDay !== null ? reDay : reNow;
    const hasFc = !!(c.forecast_power || c.realisation_now || c.realisation_today);
    const hasPr = !!(c.pr_now || c.pr_today || irrId);

    const tiles = [
      this._tile("mdi:weather-sunny", "Irradiance", spcFmt(irr), " W/m²", irrId),
      this._tile("mdi:lightning-bolt", "Énergie du jour", spcFmt(energy, 2), " kWh", c.energy_today),
      this._tile("mdi:gauge", "Rendement instantané", spcFmt(prNow, 0), " %", c.pr_now, `pr-${this._prClass(prNow)}`),
      this._tile("mdi:chart-line", "Rendement du jour", spcFmt(prDay, 0), " %", c.pr_today, `pr-${this._prClass(prDay)}`),
    ];
    if (hasFc) {
      tiles.push(this._tile("mdi:weather-partly-cloudy", "Vs prévision instant.", spcFmt(reNow, 0), " %", c.realisation_now || c.forecast_power, `pr-${this._fcClass(reNow)}`));
      tiles.push(this._tile("mdi:chart-bell-curve-cumulative", "Vs prévision du jour", spcFmt(reDay, 0), " %", c.realisation_today, `pr-${this._fcClass(reDay)}`));
    }
    if (c.temperature) tiles.push(this._tile("mdi:thermometer", "Temp. panneaux", spcFmt(temp, 1), " °C", c.temperature));

    const ilotsHtml = ilots.length
      ? `<div class="sec">Îlots de panneaux</div>
         <div class="ilots">${ilots
           .map((i) => {
             const p = this._num(i.power);
             const g = this._num(i.irradiance);
             const t = this._num(i.temperature);
             const pr = this._pr(p, i.peak, g);
             const ip = p !== null && i.peak ? Math.min(100, (p / i.peak) * 100) : 0;
             return `<div class="ilot" data-entity="${spcEsc(i.power || "")}">
               <img src="${spcEsc(i.image || SPC_DEFAULT_IMG)}" alt="" onerror="this.src='${SPC_DEFAULT_IMG}'">
               <div class="ib">
                 <div class="in"><b>${spcEsc(i.name)}</b><span>${spcFmt(p)} W${i.peak ? ` / ${spcFmt(i.peak)} Wc` : ""}</span></div>
                 <div class="bar"><i style="width:${ip}%"></i></div>
                 <div class="im">
                   ${g !== null ? `<span><ha-icon icon="mdi:weather-sunny"></ha-icon>${spcFmt(g)} W/m²</span>` : ""}
                   ${t !== null ? `<span><ha-icon icon="mdi:thermometer"></ha-icon>${spcFmt(t, 1)} °C</span>` : ""}
                   <span class="pr-${this._prClass(pr)}"><ha-icon icon="mdi:gauge"></ha-icon>${spcFmt(pr)} %</span>
                 </div>
               </div>
             </div>`;
           })
           .join("")}</div>`
      : "";

    const chartHtml = c.show_chart
      ? `<div class="sec">Production et ensoleillement — ${spcEsc(c.chart_hours)} h</div>
         <div class="chartbox">${this._chart || `<div class="wait">Chargement de l'historique…</div>`}
           <div class="legend"><span><i class="lp"></i>Puissance (W)</span>${c.forecast_power ? `<span><i class="lf"></i>Prévision (W)</span>` : ""}${c.expected_power ? `<span><i class="le"></i>Attendue (W)</span>` : ""}${irrId && (!c.expected_power || c.chart_irradiance) ? `<span><i class="lg"></i>Irradiance (W/m²)</span>` : ""}</div>
         </div>`
      : "";

    const html = `
<style>
ha-card.dark{--tx:#f4f6fb;--mu:#a9afc0;--bg:var(--g-bg-x,linear-gradient(160deg,#1b1e32 0%,#1f1b2c 55%,#1c1620 100%));--bd:rgba(255,255,255,.14);--sh:0 .6em 2em rgba(0,0,0,.35);--gl:rgba(255,255,255,.07);--glb:rgba(255,255,255,.13);--fi:rgba(255,255,255,.1);--fib:rgba(255,255,255,.18);--wa:#ff7a76}
ha-card.light{--tx:#1c2030;--mu:#5d6477;--bg:var(--g-bg-x,linear-gradient(160deg,#f8f9fd 0%,#eef1f8 55%,#f8f8fa 100%));--bd:rgba(20,24,40,.12);--sh:0 .4em 1.4em rgba(20,24,40,.12);--gl:rgba(255,255,255,.7);--glb:rgba(20,24,40,.1);--fi:rgba(20,24,40,.06);--fib:rgba(20,24,40,.14);--wa:#d64541}
ha-card{
  --ac:var(--acc-ui-x,#e8902c);--acs:color-mix(in srgb,var(--ac) 16%,transparent);
  --spc-good:#3ecf8e;--spc-warn:#f5a524;--spc-bad:#f2545b;
  background:var(--bg);border:1px solid var(--bd);border-radius:24px;overflow:hidden;color:var(--tx);box-shadow:var(--sh);
}
.hero{position:relative;height:${Number(c.image_height) || 170}px;cursor:pointer}
.hero img{width:100%;height:100%;object-fit:${c.image_fit || "cover"};display:block}
.hero:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,0) 40%,rgba(0,0,0,.65) 100%)}
.top{position:absolute;z-index:1;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;align-items:center;color:#fff}
.title{font-size:17px;font-weight:600;display:flex;gap:8px;align-items:center;text-shadow:0 1px 4px rgba(0,0,0,.5)}
.chip{font-size:12px;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,.35);backdrop-filter:blur(8px);display:flex;gap:6px;align-items:center}
.chip i{width:8px;height:8px;border-radius:50%;background:#9aa3b2}
.chip.good i{background:var(--spc-good);box-shadow:0 0 8px var(--spc-good)}
.chip.warn i{background:var(--spc-warn)}
.bottom{position:absolute;z-index:1;left:14px;right:14px;bottom:12px;color:#fff}
.big{font-size:38px;font-weight:700;line-height:1;text-shadow:0 2px 8px rgba(0,0,0,.5)}
.big span{font-size:18px;font-weight:500;margin-left:4px}
.peak{font-size:13px;opacity:.9;margin:4px 0 6px}
.bar{height:7px;border-radius:6px;background:rgba(255,255,255,.25);overflow:hidden}
.bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--ac),color-mix(in srgb,var(--ac) 55%,#fff));transition:width .6s}
.body{padding:14px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}
.tile{background:var(--gl);border:1px solid var(--glb);border-radius:16px;padding:10px 12px;cursor:pointer}
.tile ha-icon{--mdc-icon-size:18px;color:var(--ac);background:var(--acs);border-radius:10px;padding:6px}
.tv{font-size:20px;font-weight:650;margin-top:4px}
.tv span{font-size:12px;font-weight:500;color:var(--mu)}
.tl{font-size:12px;color:var(--mu)}
.pr-good .tv,.ilot .pr-good{color:var(--spc-good)}
.pr-warn .tv,.ilot .pr-warn{color:var(--spc-warn)}
.pr-bad .tv,.ilot .pr-bad{color:var(--spc-bad)}
.sec{font-size:13px;font-weight:600;color:var(--mu);margin:16px 2px 8px;text-transform:uppercase;letter-spacing:.04em}
.gt{font-size:12px;font-weight:600;color:var(--tx);margin:10px 2px 6px}
.gauge{position:relative;height:12px;border-radius:8px;
  background:linear-gradient(90deg,var(--spc-bad) 0%,var(--spc-bad) ${c.pr_warn}%,var(--spc-warn) ${c.pr_warn}%,var(--spc-warn) ${c.pr_good}%,var(--spc-good) ${c.pr_good}%,var(--spc-good) 100%);opacity:.9}
.gauge b{position:absolute;top:-4px;width:4px;height:20px;border-radius:3px;background:var(--tx);box-shadow:0 0 6px rgba(0,0,0,.4);transform:translateX(-2px);transition:left .6s}
.gl{display:flex;justify-content:space-between;font-size:12px;color:var(--mu);margin-top:6px}
.gl b{color:var(--tx)}
.chartbox{background:var(--gl);border:1px solid var(--glb);border-radius:16px;padding:10px 8px 8px}
.chart{width:100%;height:130px;display:block}
.chart .grid{stroke:var(--mu);stroke-opacity:.2;stroke-width:1;vector-effect:non-scaling-stroke}
.chart .ax{fill:var(--mu);font-size:8px}
.legend{display:flex;gap:14px;justify-content:center;font-size:12px;color:var(--mu);margin-top:4px}
.legend i{display:inline-block;width:14px;height:3px;border-radius:2px;margin-right:5px;vertical-align:middle}
.lp{background:var(--ac)}.le{background:repeating-linear-gradient(90deg,var(--spc-good) 0 5px,transparent 5px 8px)}.lf{background:repeating-linear-gradient(90deg,var(--tx) 0 2px,transparent 2px 5px);opacity:.6}.lg{background:repeating-linear-gradient(90deg,var(--mu) 0 4px,transparent 4px 7px)}
.wait{height:130px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:13px}
.ilots{display:flex;flex-direction:column;gap:10px}
.ilot{display:flex;gap:12px;align-items:center;background:var(--gl);border:1px solid var(--glb);border-radius:16px;padding:8px;cursor:pointer}
.ilot img{width:72px;height:56px;object-fit:cover;border-radius:10px;flex:none}
.ib{flex:1;min-width:0}
.in{display:flex;justify-content:space-between;gap:8px;font-size:14px;margin-bottom:5px}
.in span{color:var(--mu);font-size:13px;white-space:nowrap}
.ilot .bar{background:${dark ? "rgba(255,255,255,.12)" : "rgba(0,0,0,.08)"}}
.im{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;color:var(--mu);margin-top:6px}
.im ha-icon{--mdc-icon-size:14px;margin-right:2px;vertical-align:-2px}
</style>
<ha-card class="${dark ? "dark" : "light"}" style="${gvStyle(c, dark)}">
  <div class="hero" data-entity="${spcEsc(c.power || (ilots[0] && ilots[0].power) || "")}">
    <img src="${spcEsc(c.image || SPC_DEFAULT_IMG)}" alt="" onerror="this.src='${SPC_DEFAULT_IMG}'">
    <div class="top">
      <div class="title"><ha-icon icon="${spcEsc(c.icon || "mdi:solar-panel-large")}"></ha-icon>${spcEsc(c.title || "Production solaire")}</div>
      <div class="chip ${statusCls}"><i></i>${status}</div>
    </div>
    <div class="bottom">
      <div class="big">${spcFmt(power)}<span>W</span></div>
      <div class="peak">${pct !== null ? `${spcFmt(pct)} % de ${spcFmt(peak)} Wc` : peak ? `${spcFmt(peak)} Wc installés` : ""}${fcNowP !== null ? ` · prévu ${spcFmt(fcNowP)} W` : ""}</div>
      <div class="bar"><i style="width:${pct || 0}%"></i></div>
    </div>
  </div>
  <div class="body">
    <div class="tiles">${tiles.join("")}</div>
    <div class="sec">Santé de l'installation</div>
    ${hasFc ? this._gauge("Selon la prévision", reRef, c.fc_warn, c.fc_good, "Pas encore de prévision") : ""}
    ${hasPr ? this._gauge("Selon la sonde", prRef, c.pr_warn, c.pr_good, "Pas assez de soleil") : ""}
    ${chartHtml}
    ${ilotsHtml}
  </div>
</ha-card>`;

    if (html !== this._html) {
      this._html = html;
      this.shadowRoot.innerHTML = html;
    }
  }
}

/* =================== Éditeur visuel =================== */

const SPC_LABELS = {
  ...GV_LABELS,
  title: "Titre",
  icon: "Icône",
  image: "Photo des panneaux (ex. /local/image/panneaux.png)",
  image_height: "Hauteur de la photo (px)",
  theme: "Thème",
  power: "Puissance produite (W)",
  peak_power: "Puissance crête (Wc)",
  irradiance: "Irradiance (W/m²)",
  temperature: "Température des panneaux",
  energy_today: "Énergie du jour (kWh)",
  pr_now: "Rendement instantané (%)",
  pr_today: "Rendement du jour (%)",
  show_chart: "Afficher le graphique",
  chart_hours: "Durée du graphique (h)",
  forecast_power: "Prévision maintenant (W, Forecast.Solar)",
  realisation_now: "Production vs prévision instantanée (%)",
  realisation_today: "Production vs prévision du jour (%)",
  expected_power: "Production attendue d'après la sonde (W)",
  chart_irradiance: "Graphique : garder aussi la courbe d'irradiance",
  fc_good: "Prévision : seuil « bon » (%)",
  fc_warn: "Prévision : seuil « à surveiller » (%)",
  pr_good: "Seuil « bon » (%)",
  pr_warn: "Seuil « à surveiller » (%)",
  name: "Nom de l'îlot",
};

const SPC_SCHEMA = [
  { name: "title", selector: { text: {} } },
  { name: "icon", selector: { icon: {} } },
  { name: "image", selector: { text: {} } },
  { name: "image_height", selector: { number: { min: 80, max: 400, step: 10, mode: "box", unit_of_measurement: "px" } } },
  { name: "power", selector: { entity: { domain: "sensor" } } },
  { name: "peak_power", selector: { number: { min: 0, max: 100000, step: 10, mode: "box", unit_of_measurement: "Wc" } } },
  { name: "irradiance", selector: { entity: { domain: "sensor" } } },
  { name: "temperature", selector: { entity: { domain: "sensor" } } },
  { name: "energy_today", selector: { entity: { domain: "sensor" } } },
  { name: "pr_now", selector: { entity: { domain: "sensor" } } },
  { name: "pr_today", selector: { entity: { domain: "sensor" } } },
  { name: "forecast_power", selector: { entity: { domain: "sensor" } } },
  { name: "realisation_now", selector: { entity: { domain: "sensor" } } },
  { name: "realisation_today", selector: { entity: { domain: "sensor" } } },
  { name: "expected_power", selector: { entity: { domain: "sensor" } } },
  { name: "show_chart", selector: { boolean: {} } },
  { name: "chart_irradiance", selector: { boolean: {} } },
  { name: "chart_hours", selector: { number: { min: 6, max: 72, step: 1, mode: "box", unit_of_measurement: "h" } } },
  { name: "pr_good", selector: { number: { min: 0, max: 100, step: 1, mode: "box", unit_of_measurement: "%" } } },
  { name: "pr_warn", selector: { number: { min: 0, max: 100, step: 1, mode: "box", unit_of_measurement: "%" } } },
  { name: "fc_good", selector: { number: { min: 0, max: 150, step: 1, mode: "box", unit_of_measurement: "%" } } },
  { name: "fc_warn", selector: { number: { min: 0, max: 150, step: 1, mode: "box", unit_of_measurement: "%" } } },
  { name: "theme", selector: { select: { mode: "dropdown", options: [{ value: "auto", label: "Automatique" }, { value: "light", label: "Clair" }, { value: "dark", label: "Sombre" }] } } },
  { type: "expandable", name: "", title: "Nuance de couleur", schema: GV_FIELDS },
];

const SPC_ILOT_SCHEMA = [
  { name: "name", selector: { text: {} } },
  { name: "image", selector: { text: {} } },
  { name: "power", selector: { entity: { domain: "sensor" } } },
  { name: "peak_power", selector: { number: { min: 0, max: 100000, step: 10, mode: "box", unit_of_measurement: "Wc" } } },
  { name: "irradiance", selector: { entity: { domain: "sensor" } } },
  { name: "temperature", selector: { entity: { domain: "sensor" } } },
];

class SolarPanelCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this.querySelectorAll("ha-form").forEach((f) => (f.hass = hass));
  }

  _emit() {
    const ev = new Event("config-changed", { bubbles: true, composed: true });
    ev.detail = { config: this._config };
    this.dispatchEvent(ev);
  }

  _label = (s) => SPC_LABELS[s.name] || s.name;

  _render() {
    if (!this._config) return;
    this.innerHTML = `
<style>
.spc-ed h3{margin:20px 0 6px;font-size:15px}
.spc-il{border:1px solid var(--divider-color);border-radius:12px;padding:10px;margin-bottom:10px}
.spc-il-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:600}
.spc-btn{cursor:pointer;border:none;border-radius:10px;padding:8px 12px;background:var(--primary-color);color:var(--text-primary-color,#fff);font-size:14px}
.spc-del{background:var(--error-color,#db4437)}
.spc-hint{font-size:12px;color:var(--secondary-text-color);margin:4px 0 10px}
</style>
<div class="spc-ed">
  <div class="spc-main"></div>
  <h3>Îlots de panneaux</h3>
  <div class="spc-hint">Un îlot par groupe de panneaux, avec sa propre photo, sa puissance et, si tu en as un, son pyranomètre. Si la puissance générale est vide, la carte additionne les îlots.</div>
  <div class="spc-ilots"></div>
  <button class="spc-btn spc-add">+ Ajouter un îlot</button>
</div>`;

    const main = document.createElement("ha-form");
    main.hass = this._hass;
    main.schema = SPC_SCHEMA;
    main.data = { theme: "auto", ...GV_DEFAULTS, show_chart: true, chart_hours: 24, pr_good: 75, pr_warn: 60, fc_good: 90, fc_warn: 70, ...this._config, ilots: undefined };
    main.computeLabel = this._label;
    main.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const ilots = this._config.ilots;
      this._config = { ...ev.detail.value };
      if (ilots) this._config.ilots = ilots;
      else delete this._config.ilots;
      this._emit();
    });
    this.querySelector(".spc-main").appendChild(main);

    const box = this.querySelector(".spc-ilots");
    (this._config.ilots || []).forEach((il, idx) => {
      const wrap = document.createElement("div");
      wrap.className = "spc-il";
      wrap.innerHTML = `<div class="spc-il-h"><span>Îlot ${idx + 1}</span><button class="spc-btn spc-del">Supprimer</button></div>`;
      const f = document.createElement("ha-form");
      f.hass = this._hass;
      f.schema = SPC_ILOT_SCHEMA;
      f.data = il;
      f.computeLabel = this._label;
      f.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const list = [...(this._config.ilots || [])];
        list[idx] = ev.detail.value;
        this._config = { ...this._config, ilots: list };
        this._emit();
      });
      wrap.appendChild(f);
      wrap.querySelector(".spc-del").addEventListener("click", () => {
        const list = [...(this._config.ilots || [])];
        list.splice(idx, 1);
        this._config = { ...this._config };
        if (list.length) this._config.ilots = list;
        else delete this._config.ilots;
        this._emit();
        this._render();
      });
      box.appendChild(wrap);
    });

    this.querySelector(".spc-add").addEventListener("click", () => {
      const list = [...(this._config.ilots || [])];
      list.push({ name: `Îlot ${list.length + 1}` });
      this._config = { ...this._config, ilots: list };
      this._emit();
      this._render();
    });
  }
}

if (!customElements.get("solar-panel-card")) {
  customElements.define("solar-panel-card", SolarPanelCard);
  customElements.define("solar-panel-card-editor", SolarPanelCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "solar-panel-card", name: "Solaire — Production et rendement (FR)", description: "Production et rendement solaire, avec photo des panneaux et îlots", preview: true });
}

console.info(`%c SOLAR-PANEL-CARD %c v${SPC_VERSION} `, "color:#fff;background:#e8902c;font-weight:700;border-radius:3px 0 0 3px;padding:2px 4px", "color:#e8902c;background:#fff;font-weight:700;border-radius:0 3px 3px 0;padding:2px 4px");
}
