/**
 * OBRAS BH: MONITOR TOTAL — Application Logic
 * ============================================
 * Deployment strategy (3-tier, in priority order):
 *
 *   Tier 1 — LIVE DATA  : PBH CKAN API via allorigins.win CORS proxy.
 *                          Works on GitHub Pages / any static host.
 *   Tier 2 — CSV FALLBACK: If API fails, downloads raw CSV via same proxy
 *                          and parses with PapaParse.
 *   Tier 3 — DEMO DATA  : If all network calls fail (offline / portal down),
 *                         loads ~50 realistic embedded records so the dashboard
 *                         is NEVER empty.
 *
 * UI labels: Portuguese | Code comments: English
 */

/* ============================================================
   CONFIGURATION
   ============================================================ */

/**
 * Public CORS proxy (allorigins.win).
 * Wraps any URL so browsers can fetch cross-origin from a static host.
 * Response shape: { contents: "<raw response string>" }
 */
const CORS_PROXY    = 'https://api.allorigins.win/get?url=';
const CKAN_BASE     = 'https://dados.pbh.gov.br/api/3/action/datastore_search';
const CKAN_PKG_BASE = 'https://dados.pbh.gov.br/api/3/action/package_show';

const DATASETS = {
  public:   'obras-publicas_2',
  licensed: 'obra-em-logradouro-licenciada'
};

const CKAN_LIMIT = 3000;

/**
 * Spatial Fallback Dictionary:
 * Maps each BH Regional to a representative central coordinate.
 * Used when a record has no valid lat/lng columns.
 */
const REGIONAL_COORDS = {
  'Barreiro':   { lat: -19.9910, lng: -44.0290 },
  'Centro-Sul': { lat: -19.9285, lng: -43.9407 },
  'Leste':      { lat: -19.9070, lng: -43.8920 },
  'Nordeste':   { lat: -19.8720, lng: -43.9100 },
  'Noroeste':   { lat: -19.9100, lng: -43.9690 },
  'Norte':      { lat: -19.8680, lng: -43.9550 },
  'Oeste':      { lat: -19.9520, lng: -43.9870 },
  'Pampulha':   { lat: -19.8647, lng: -43.9712 },
  'Venda Nova': { lat: -19.8320, lng: -43.9520 },
  'default':    { lat: -19.9191, lng: -43.9386 }
};

/* ============================================================
   EMBEDDED DEMO DATA
   Realistic BH works used when all network calls fail.
   ============================================================ */

const DEMO_PUBLIC = [
  { descricao:'Recapeamento Av. Afonso Pena', logradouro:'Av. Afonso Pena, 1500', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Construtora Camargo & Filhos', valor_contrato:'4850000', latitude:'-19.9285', longitude:'-43.9407' },
  { descricao:'Construcao de Escola Municipal', logradouro:'R. Padre Eustaquio, 800', regional:'Barreiro', situacao:'Em Licitacao', contratada:'Edificar Construcoes Ltda', valor_contrato:'8200000', latitude:'-19.9910', longitude:'-44.0290' },
  { descricao:'Reforma do Viaduto Santa Tereza', logradouro:'Viaduto Santa Tereza s/n', regional:'Leste', situacao:'Concluida', contratada:'Engenharia Estrutural BH', valor_contrato:'12400000', latitude:'-19.9170', longitude:'-43.9065' },
  { descricao:'Ampliacao do CRAS Venda Nova', logradouro:'Av. Vilarinho, 3200', regional:'Venda Nova', situacao:'Em Execucao', contratada:'Alpha Construcoes ME', valor_contrato:'1900000', latitude:'-19.8320', longitude:'-43.9520' },
  { descricao:'Ciclovia Av. Antonio Carlos', logradouro:'Av. Antonio Carlos, 6620', regional:'Pampulha', situacao:'Em Execucao', contratada:'Mobilidade Verde S.A.', valor_contrato:'3300000', latitude:'-19.8647', longitude:'-43.9712' },
  { descricao:'Pavimentacao R. dos Carijos', logradouro:'R. dos Carijos, 450', regional:'Centro-Sul', situacao:'Concluida', contratada:'Pavimenta BH Ltda', valor_contrato:'980000', latitude:'-19.9210', longitude:'-43.9450' },
  { descricao:'Construcao UPA Nordeste', logradouro:'R. Itamarandiba, 200', regional:'Nordeste', situacao:'Em Execucao', contratada:'Sante Edificacoes S.A.', valor_contrato:'15600000', latitude:'-19.8720', longitude:'-43.9100' },
  { descricao:'Revitalizacao Praca da Estacao', logradouro:'Praca da Estacao, s/n', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Arte Urbana Projetos Ltda', valor_contrato:'6700000', latitude:'-19.9169', longitude:'-43.9349' },
  { descricao:'Drenagem Pluvial Norte', logradouro:'R. Itapebi, 120', regional:'Norte', situacao:'Em Licitacao', contratada:'Aguasul Engenharia', valor_contrato:'2400000', latitude:'-19.8680', longitude:'-43.9550' },
  { descricao:'Muro de Arrimo Morro das Pedras', logradouro:'R. Almirante Tamandare, 670', regional:'Oeste', situacao:'Concluida', contratada:'GeoEstrutural BH', valor_contrato:'1100000', latitude:'-19.9510', longitude:'-43.9890' },
  { descricao:'Reforma Mercado Distrital Noroeste', logradouro:'Av. Havai, 100', regional:'Noroeste', situacao:'Em Execucao', contratada:'Reformas & Obras Gerais ME', valor_contrato:'870000', latitude:'-19.9090', longitude:'-43.9700' },
  { descricao:'Passeios Acessiveis Leste', logradouro:'R. Guaratinga, 45', regional:'Leste', situacao:'Concluida', contratada:'Inclusao Urbana Engenharia', valor_contrato:'430000', latitude:'-19.9080', longitude:'-43.8940' },
  { descricao:'Sinalizacao de Transito Venda Nova', logradouro:'Av. Vilarinho, 1800', regional:'Venda Nova', situacao:'Concluida', contratada:'Sinaltec Sinalizacao Ltda', valor_contrato:'620000', latitude:'-19.8340', longitude:'-43.9510' },
  { descricao:'Reforma do Teatro Municipal', logradouro:'Av. Afonso Pena, 375', regional:'Centro-Sul', situacao:'Em Licitacao', contratada:'Patrimonio & Restauro S.A.', valor_contrato:'22000000', latitude:'-19.9265', longitude:'-43.9380' },
  { descricao:'Implantacao de Pracas Barreiro', logradouro:'R. Padre Eustaquio, 1200', regional:'Barreiro', situacao:'Em Execucao', contratada:'Verde Cidade Paisagismo', valor_contrato:'760000', latitude:'-19.9900', longitude:'-44.0260' },
  { descricao:'Contencao de Encostas Noroeste', logradouro:'R. Deputado Alvaro Botelho, 80', regional:'Noroeste', situacao:'Em Execucao', contratada:'GeoEstrutural BH', valor_contrato:'3900000', latitude:'-19.9110', longitude:'-43.9670' },
  { descricao:'Ampliacao Av. Raja Gabaglia', logradouro:'Av. Raja Gabaglia, 3000', regional:'Oeste', situacao:'Em Licitacao', contratada:'Terramax Engenharia S.A.', valor_contrato:'18500000', latitude:'-19.9530', longitude:'-43.9860' },
  { descricao:'Posto de Saude Nordeste II', logradouro:'R. Padre Marinho, 115', regional:'Nordeste', situacao:'Concluida', contratada:'Sante Edificacoes S.A.', valor_contrato:'4100000', latitude:'-19.8710', longitude:'-43.9120' },
  { descricao:'Canalizacao Corrego Cachoeirinha', logradouro:'R. Jacui, 550', regional:'Norte', situacao:'Em Execucao', contratada:'Aguasul Engenharia', valor_contrato:'7800000', latitude:'-19.8660', longitude:'-43.9560' },
  { descricao:'Reforma Estadio Independencia', logradouro:'R. Pitangui, 900', regional:'Leste', situacao:'Concluida', contratada:'Sport Venue Construcoes', valor_contrato:'34000000', latitude:'-19.9060', longitude:'-43.8900' },
  { descricao:'CEU das Artes Pampulha', logradouro:'R. Professor Moraes, 563', regional:'Pampulha', situacao:'Em Execucao', contratada:'Cultura & Concreto Ltda', valor_contrato:'9200000', latitude:'-19.8640', longitude:'-43.9730' },
  { descricao:'Requalificacao Calcadao R. Caetes', logradouro:'R. Caetes, 800', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Pavimenta BH Ltda', valor_contrato:'1400000', latitude:'-19.9220', longitude:'-43.9420' },
  { descricao:'Viaduto Anel Rodoviario', logradouro:'Anel Rodoviario km 28', regional:'Barreiro', situacao:'Em Execucao', contratada:'InfraEstruturas Brasil S.A.', valor_contrato:'45000000', latitude:'-19.9920', longitude:'-44.0300' },
  { descricao:'Parque Linear Ribeirao Arrudas', logradouro:'Av. do Contorno, 6500', regional:'Leste', situacao:'Em Licitacao', contratada:'Verde Cidade Paisagismo', valor_contrato:'11000000', latitude:'-19.9100', longitude:'-43.8870' },
  { descricao:'Reforma Complexo Esportivo Norte', logradouro:'Av. Cristiano Machado, 4200', regional:'Norte', situacao:'Concluida', contratada:'Sport Venue Construcoes', valor_contrato:'2800000', latitude:'-19.8690', longitude:'-43.9520' }
];

const DEMO_LICENSED = [
  { descricao:'Rede de Gas Savassi', logradouro:'R. Pernambuco, 200', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Gasmig S.A.', valor:'5600000', latitude:'-19.9330', longitude:'-43.9346' },
  { descricao:'Fibra Optica Mangabeiras', logradouro:'Av. Raja Gabaglia, 1000', regional:'Oeste', situacao:'Concluida', contratada:'Claro NET Fibra', valor:'320000', latitude:'-19.9500', longitude:'-43.9870' },
  { descricao:'Reforma de Fachada Funcionarios', logradouro:'Av. do Contorno, 3200', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Arquitetos Associados BH', valor:'180000', latitude:'-19.9250', longitude:'-43.9370' },
  { descricao:'Posto de Combustivel Santa Efigenia', logradouro:'Av. Bias Fortes, 500', regional:'Centro-Sul', situacao:'Em Licitacao', contratada:'Petrogas Distribuicao', valor:'1200000', latitude:'-19.9290', longitude:'-43.9400' },
  { descricao:'Abertura Vala Agua Buritis', logradouro:'R. Desembargador Barcelos, 80', regional:'Oeste', situacao:'Concluida', contratada:'COPASA MG', valor:'95000', latitude:'-19.9540', longitude:'-43.9830' },
  { descricao:'Estacionamento Subterraneo Lourdes', logradouro:'R. Tome de Souza, 900', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'SubPark Construcoes', valor:'8900000', latitude:'-19.9310', longitude:'-43.9360' },
  { descricao:'Antena 5G Colegio Batista', logradouro:'R. Paraiba, 1400', regional:'Centro-Sul', situacao:'Concluida', contratada:'TIM S.A.', valor:'140000', latitude:'-19.9340', longitude:'-43.9340' },
  { descricao:'Reforma Galeria Comercial Barreiro', logradouro:'Av. Afonso Vaz de Melo, 400', regional:'Barreiro', situacao:'Em Execucao', contratada:'Reformas & Obras Gerais ME', valor:'560000', latitude:'-19.9890', longitude:'-44.0270' },
  { descricao:'Substituicao Tubulacao Floresta', logradouro:'R. Itutinga, 300', regional:'Leste', situacao:'Concluida', contratada:'COPASA MG', valor:'210000', latitude:'-19.9120', longitude:'-43.8960' },
  { descricao:'Galpao Industrial Venda Nova', logradouro:'R. Padre Pedro Pinto, 1200', regional:'Venda Nova', situacao:'Em Execucao', contratada:'IndusBuild Construtora', valor:'3400000', latitude:'-19.8310', longitude:'-43.9530' },
  { descricao:'Rede Eletrica Subterranea Pampulha', logradouro:'Av. Portugal, 3800', regional:'Pampulha', situacao:'Em Licitacao', contratada:'CEMIG D', valor:'4200000', latitude:'-19.8630', longitude:'-43.9720' },
  { descricao:'Reforma Supermercado Nordeste', logradouro:'R. Piaui, 900', regional:'Nordeste', situacao:'Concluida', contratada:'Alfa Construcoes ME', valor:'750000', latitude:'-19.8730', longitude:'-43.9090' },
  { descricao:'Fibra Hospital Odilon Behrens', logradouro:'R. Formiga, 50', regional:'Noroeste', situacao:'Concluida', contratada:'Claro NET Fibra', valor:'88000', latitude:'-19.9120', longitude:'-43.9660' },
  { descricao:'Posto Bancario Norte Shopping', logradouro:'Av. Cristiano Machado, 4000', regional:'Norte', situacao:'Em Execucao', contratada:'BancoBuild Ltda', valor:'650000', latitude:'-19.8670', longitude:'-43.9530' },
  { descricao:'Abertura Vala Telecom Graja\u00fa', logradouro:'Av. do Contorno, 1200', regional:'Centro-Sul', situacao:'Concluida', contratada:'Oi Fibra', valor:'130000', latitude:'-19.9280', longitude:'-43.9420' },
  { descricao:'Demolicao e Reconstrucao Sao Pedro', logradouro:'R. Grao Mogol, 40', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Nova Estrutura BH', valor:'1100000', latitude:'-19.9300', longitude:'-43.9390' },
  { descricao:'Lava-Rapido Caicara', logradouro:'Av. Vereador Cicero Illdefonso, 800', regional:'Noroeste', situacao:'Em Licitacao', contratada:'Agua Brilho ME', valor:'380000', latitude:'-19.9100', longitude:'-43.9700' },
  { descricao:'Galeria de Arte Funcionarios', logradouro:'R. Goncalves Dias, 1200', regional:'Centro-Sul', situacao:'Concluida', contratada:'Espaco Arte Construcoes', valor:'420000', latitude:'-19.9270', longitude:'-43.9410' },
  { descricao:'Drenagem Particular Castelo', logradouro:'Av. Raja Gabaglia, 2200', regional:'Oeste', situacao:'Em Execucao', contratada:'Hidrosul Engenharia', valor:'290000', latitude:'-19.9550', longitude:'-43.9840' },
  { descricao:'Academia Publica Santa Amelia', logradouro:'R. Itaberaba, 560', regional:'Pampulha', situacao:'Em Execucao', contratada:'Sport Build Ltda', valor:'480000', latitude:'-19.8660', longitude:'-43.9700' },
  { descricao:'Reforma Hotel Barro Preto', logradouro:'R. Espirito Santo, 1200', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'Hospitality Builders', valor:'2600000', latitude:'-19.9230', longitude:'-43.9400' },
  { descricao:'Subestacao Eletrica Anel Rodoviario', logradouro:'Anel Rodoviario km 12', regional:'Barreiro', situacao:'Em Licitacao', contratada:'CEMIG D', valor:'6800000', latitude:'-19.9930', longitude:'-44.0280' },
  { descricao:'Rede de Gas Anchieta', logradouro:'R. Claudio Manoel, 900', regional:'Centro-Sul', situacao:'Concluida', contratada:'Gasmig S.A.', valor:'340000', latitude:'-19.9340', longitude:'-43.9390' },
  { descricao:'Modernizacao Elevadores Edificio Central', logradouro:'Av. Alvares Cabral, 400', regional:'Centro-Sul', situacao:'Em Execucao', contratada:'ElevaMax Ltda', valor:'900000', latitude:'-19.9280', longitude:'-43.9430' },
  { descricao:'Torre de Telecom Venda Nova', logradouro:'Av. Vilarinho, 4000', regional:'Venda Nova', situacao:'Em Execucao', contratada:'TIM S.A.', valor:'560000', latitude:'-19.8300', longitude:'-43.9540' }
];

/* ============================================================
   MAP INITIALISATION
   ============================================================ */

const map = L.map('map', {
  center: [-19.9191, -43.9386],
  zoom: 12,
  zoomControl: true,
  preferCanvas: true  // Canvas renderer for high marker-count performance
});

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
  attribution: '© OpenStreetMap contributors © CARTO',
  subdomains: 'abcd',
  maxZoom: 19,
  minZoom: 10
}).addTo(map);

/* ============================================================
   STATE
   ============================================================ */

const state = {
  allWorks:       [],
  filteredWorks:  [],
  activeType:     'all',
  activeStatuses: new Set(),
  searchQuery:    '',
  regionalFilter: '',
  markerLayer:    L.layerGroup().addTo(map),
  statusOptions:  new Set(),
  usingDemoData:  false
};

/* ============================================================
   DOM REFERENCES
   ============================================================ */

const DOM = {
  valTotal:      document.getElementById('val-total'),
  valPublic:     document.getElementById('val-public'),
  valLicensed:   document.getElementById('val-licensed'),
  statusDot:     document.getElementById('status-dot'),
  statusText:    document.getElementById('status-text'),
  searchInput:   document.getElementById('search-input'),
  regionalSel:   document.getElementById('regional-select'),
  statusFilters: document.getElementById('status-filters'),
  resultsCount:  document.getElementById('results-count'),
  mapLoading:    document.getElementById('map-loading'),
  loaderText:    document.getElementById('loader-text'),
  loaderBar:     document.getElementById('loader-bar'),
  mapError:      document.getElementById('map-error'),
  errorMessage:  document.getElementById('error-message'),
  retryBtn:      document.getElementById('retry-btn'),
  btnAll:        document.getElementById('btn-all'),
  btnPublic:     document.getElementById('btn-public'),
  btnLicensed:   document.getElementById('btn-licensed')
};

/* ============================================================
   TIER 1 + 2: CORS-PROXIED NETWORK FETCHERS
   ============================================================ */

/**
 * Fetches any URL through the allorigins.win CORS proxy.
 * Returns the raw text body of the target resource.
 */
async function proxyFetch(targetUrl) {
  const proxied = `${CORS_PROXY}${encodeURIComponent(targetUrl)}`;
  const res     = await fetch(proxied, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Proxy responded ${res.status}`);
  const wrapper = await res.json();
  if (!wrapper.contents) throw new Error('Proxy returned empty contents');
  return wrapper.contents;
}

/** Tier 1: CKAN Datastore API via CORS proxy */
async function fetchCKAN(resourceId, label) {
  const url  = `${CKAN_BASE}?resource_id=${encodeURIComponent(resourceId)}&limit=${CKAN_LIMIT}`;
  const text = await proxyFetch(url);
  const json = JSON.parse(text);
  if (!json.success) throw new Error(`CKAN success:false for ${label}`);
  return json.result.records || [];
}

/** Tier 2: Package metadata → CSV URL → PapaParse, all via CORS proxy */
async function fetchCSVFallback(resourceId, label) {
  // Find CSV URL from package metadata
  let csvUrl = null;
  try {
    const pkgText = await proxyFetch(`${CKAN_PKG_BASE}?id=${encodeURIComponent(resourceId)}`);
    const pkgJson = JSON.parse(pkgText);
    if (pkgJson.success && pkgJson.result.resources) {
      const r = pkgJson.result.resources.find(x => x.format && x.format.toUpperCase() === 'CSV');
      if (r) csvUrl = r.url;
    }
  } catch (_) { /* fall through to constructed URL */ }

  if (!csvUrl) {
    csvUrl = `https://dados.pbh.gov.br/dataset/${resourceId}/download/${resourceId}.csv`;
  }

  const csvText = await proxyFetch(csvUrl);
  const result  = Papa.parse(csvText, { header: true, skipEmptyLines: true });
  return result.data;
}

/* ============================================================
   COORDINATE RESOLUTION — Spatial Fallback
   ============================================================ */

const LAT_COLS      = ['latitude','lat','LATITUDE','LAT','geo_lat','GEOM_LAT'];
const LNG_COLS      = ['longitude','lng','lon','LONGITUDE','LNG','LON','geo_lng','GEOM_LNG'];
const REGIONAL_COLS = ['regional','REGIONAL','regional_administrativa','REGIONAL_ADMINISTRATIVA'];

function resolveCoordinates(row) {
  for (const lc of LAT_COLS) {
    for (const gc of LNG_COLS) {
      const lat = parseFloat(String(row[lc] || '').replace(',', '.'));
      const lng = parseFloat(String(row[gc] || '').replace(',', '.'));
      if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
        if (lat > -20.15 && lat < -19.75 && lng > -44.15 && lng < -43.85) {
          return { lat, lng, isFallback: false };
        }
      }
    }
  }

  let regional = '';
  for (const col of REGIONAL_COLS) {
    if (row[col]) { regional = String(row[col]).trim(); break; }
  }

  const key  = Object.keys(REGIONAL_COORDS).find(k => k !== 'default' && regional.toLowerCase().includes(k.toLowerCase()));
  const base = REGIONAL_COORDS[key || 'default'];
  const j    = () => (Math.random() - 0.5) * 0.018;

  return { lat: base.lat + j(), lng: base.lng + j(), isFallback: true, regional: key || 'BH' };
}

/* ============================================================
   NORMALISATION
   ============================================================ */

const FIELD_MAP = {
  description: ['descricao','DESCRICAO','descricao_obra','nome_obra','NOME_OBRA','objeto','OBJETO'],
  contractor:  ['contratada','CONTRATADA','executor','EXECUTOR','empresa','EMPRESA','razao_social'],
  investment:  ['valor_contrato','VALOR_CONTRATO','investimento','INVESTIMENTO','valor','VALOR','valor_estimado'],
  status:      ['situacao','SITUACAO','status','STATUS','situacao_obra','SITUACAO_OBRA'],
  address:     ['logradouro','LOGRADOURO','endereco','ENDERECO','local','LOCAL'],
  regional:    REGIONAL_COLS
};

function getField(row, field) {
  for (const col of (FIELD_MAP[field] || [])) {
    if (row[col] != null && row[col] !== '') return String(row[col]).trim();
  }
  return '';
}

function formatCurrency(v) {
  const n = parseFloat(String(v).replace(/[^\d,.-]/g, '').replace(',', '.'));
  return isNaN(n) || n === 0 ? 'Nao informado' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

function normaliseRecord(row, type) {
  const coords = resolveCoordinates(row);
  return {
    type,
    description:      getField(row, 'description') || 'Obra sem descricao',
    contractor:       getField(row, 'contractor')  || 'Nao informado',
    investment:       formatCurrency(getField(row, 'investment')),
    status:           getField(row, 'status')      || 'Nao informado',
    address:          getField(row, 'address')     || '',
    regional:         getField(row, 'regional')    || '',
    lat:              coords.lat,
    lng:              coords.lng,
    isFallback:       coords.isFallback,
    fallbackRegional: coords.regional || ''
  };
}

/* ============================================================
   MARKER RENDERING
   ============================================================ */

function createMarker(work) {
  const color       = work.type === 'public' ? '#FF8C00' : '#00BFFF';
  const fillOpacity = work.isFallback ? 0.35 : 0.75;
  const radius      = work.isFallback ? 6 : 7;

  const m = L.circleMarker([work.lat, work.lng], {
    radius, color, weight: work.isFallback ? 1 : 1.5,
    opacity: 0.9, fillColor: color, fillOpacity,
    dashArray: work.isFallback ? '3 3' : null
  });

  m.bindPopup(buildPopupHTML(work), { maxWidth: 340, className: 'obras-popup' });
  m.on('mouseover', function() { this.setStyle({ radius: radius + 3, fillOpacity: 0.95 }); });
  m.on('mouseout',  function() { this.setStyle({ radius, fillOpacity }); });
  return m;
}

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function buildPopupHTML(work) {
  const typeLabel = work.type === 'public' ? 'PUBLICA' : 'LICENCIADA';
  const typeClass = work.type === 'public' ? 'public'  : 'licensed';
  const demoNote  = state.usingDemoData
    ? '<div class="popup-fallback-notice">&#128202; Dados de demonstracao — portal indisponivel</div>' : '';
  const fbNote    = work.isFallback && !state.usingDemoData
    ? `<div class="popup-fallback-notice">&#9888; Localizacao estimada — Regional ${esc(work.fallbackRegional)}</div>` : '';

  return `
    <div class="popup-inner">
      <span class="popup-type-badge ${typeClass}">&#9679; ${typeLabel}</span>
      <div class="popup-title">${esc(work.description)}</div>
      <div class="popup-grid">
        <div class="popup-field">
          <span class="popup-field-label">CONTRATADA</span>
          <span class="popup-field-value">${esc(work.contractor)}</span>
        </div>
        <div class="popup-field">
          <span class="popup-field-label">INVESTIMENTO</span>
          <span class="popup-field-value accent">${esc(work.investment)}</span>
        </div>
        ${work.address  ? `<div class="popup-field"><span class="popup-field-label">ENDERECO</span><span class="popup-field-value">${esc(work.address)}</span></div>` : ''}
        ${work.regional ? `<div class="popup-field"><span class="popup-field-label">REGIONAL</span><span class="popup-field-value">${esc(work.regional)}</span></div>` : ''}
        <div class="popup-field">
          <span class="popup-field-label">STATUS</span>
          <span class="popup-field-value">${esc(work.status)}</span>
        </div>
      </div>
      ${fbNote}${demoNote}
    </div>`;
}

/* ============================================================
   FILTERING ENGINE
   ============================================================ */

function applyFilters() {
  const q = state.searchQuery.toLowerCase().trim();

  state.filteredWorks = state.allWorks.filter(w => {
    if (state.activeType !== 'all' && w.type !== state.activeType) return false;
    if (state.regionalFilter && !w.regional.toLowerCase().includes(state.regionalFilter.toLowerCase())) return false;
    if (state.activeStatuses.size > 0 && !state.activeStatuses.has(w.status)) return false;
    if (q && !`${w.description} ${w.address} ${w.regional} ${w.status}`.toLowerCase().includes(q)) return false;
    return true;
  });

  state.markerLayer.clearLayers();
  state.filteredWorks.forEach(w => state.markerLayer.addLayer(createMarker(w)));
  DOM.resultsCount.textContent = `${state.filteredWorks.length.toLocaleString('pt-BR')} obras`;
}

/* ============================================================
   UI — STATUS FILTER BUILDER
   ============================================================ */

function buildStatusFilters() {
  DOM.statusFilters.innerHTML = '';
  const sorted = [...state.statusOptions].sort();
  state.activeStatuses.clear();
  sorted.forEach(s => state.activeStatuses.add(s));

  sorted.forEach(status => {
    const label       = document.createElement('label');
    label.className   = 'status-checkbox';
    const cb          = document.createElement('input');
    cb.type           = 'checkbox';
    cb.checked        = true;
    cb.value          = status;
    cb.addEventListener('change', () => {
      cb.checked ? state.activeStatuses.add(status) : state.activeStatuses.delete(status);
      applyFilters();
    });
    const span       = document.createElement('span');
    span.textContent = status;
    span.title       = status;
    label.append(cb, span);
    DOM.statusFilters.appendChild(label);
  });

  if (sorted.length === 0) {
    DOM.statusFilters.innerHTML = '<span style="font-size:11px;color:#555">Sem dados de status</span>';
  }
}

/* ============================================================
   UI — KPI COUNTERS & STATUS
   ============================================================ */

function animateCounter(el, target) {
  const start = performance.now();
  const dur   = 900;
  (function tick(now) {
    const p = Math.min((now - start) / dur, 1);
    el.textContent = Math.round((1 - Math.pow(1 - p, 3)) * target).toLocaleString('pt-BR');
    if (p < 1) requestAnimationFrame(tick);
  })(performance.now());
}

function updateKPIs() {
  animateCounter(DOM.valTotal,    state.allWorks.length);
  animateCounter(DOM.valPublic,   state.allWorks.filter(w => w.type === 'public').length);
  animateCounter(DOM.valLicensed, state.allWorks.filter(w => w.type === 'licensed').length);
}

function setLoaderProgress(pct, text) {
  DOM.loaderBar.style.width = `${pct}%`;
  if (text) DOM.loaderText.textContent = text;
}

function setStatus(cls, text) {
  DOM.statusDot.className    = `status-dot ${cls}`;
  DOM.statusText.textContent = text;
}

function hideLoader() {
  DOM.mapLoading.classList.add('fade-out');
  setTimeout(() => { DOM.mapLoading.style.display = 'none'; }, 500);
}

/* ============================================================
   TIER 3: DEMO DATA LOADER
   ============================================================ */

function loadDemoData() {
  state.usingDemoData = true;
  const works = [
    ...DEMO_PUBLIC.map(r   => normaliseRecord(r, 'public')),
    ...DEMO_LICENSED.map(r => normaliseRecord(r, 'licensed'))
  ];
  works.forEach(w => { if (w.status) state.statusOptions.add(w.status); });
  return works;
}

/* ============================================================
   DATASET LOADER (tries Tier 1 then Tier 2)
   ============================================================ */

async function loadDataset(resourceId, type, label) {
  // Tier 1: CKAN API
  try {
    const rows  = await fetchCKAN(resourceId, label);
    const works = rows.map(r => normaliseRecord(r, type));
    works.forEach(w => { if (w.status) state.statusOptions.add(w.status); });
    console.info(`[BH Monitor] Tier1 OK: ${works.length} rows for "${label}"`);
    return works;
  } catch (e1) {
    console.warn(`[BH Monitor] Tier1 fail (${label}): ${e1.message}`);
  }

  // Tier 2: CSV download
  try {
    const rows  = await fetchCSVFallback(resourceId, label);
    const works = rows.map(r => normaliseRecord(r, type));
    works.forEach(w => { if (w.status) state.statusOptions.add(w.status); });
    console.info(`[BH Monitor] Tier2 OK: ${works.length} rows for "${label}"`);
    return works;
  } catch (e2) {
    console.warn(`[BH Monitor] Tier2 fail (${label}): ${e2.message}`);
    return [];
  }
}

/* ============================================================
   MAIN INITIALISE
   ============================================================ */

async function initialise() {
  // Reset state
  Object.assign(state, { allWorks: [], filteredWorks: [], usingDemoData: false, statusOptions: new Set() });
  state.markerLayer.clearLayers();

  setStatus('', 'CONECTANDO...');
  setLoaderProgress(5, 'Conectando ao Portal Dados PBH...');

  let publicWorks = [], licensedWorks = [];

  try {
    setLoaderProgress(20, 'Buscando obras publicas...');
    [publicWorks, licensedWorks] = await Promise.all([
      loadDataset(DATASETS.public,   'public',   'Obras Publicas'),
      (async () => {
        setLoaderProgress(50, 'Buscando obras licenciadas...');
        return loadDataset(DATASETS.licensed, 'licensed', 'Obras Licenciadas');
      })()
    ]);
  } catch (err) {
    console.warn('[BH Monitor] Promise.all failed:', err.message);
  }

  setLoaderProgress(80, 'Processando dados espaciais...');

  const networkTotal = publicWorks.length + licensedWorks.length;

  if (networkTotal > 0) {
    state.allWorks = [...publicWorks, ...licensedWorks];
    setStatus('online', `${state.allWorks.length.toLocaleString('pt-BR')} OBRAS CARREGADAS`);
    console.info(`[BH Monitor] Live data loaded. Total: ${state.allWorks.length}`);
  } else {
    // Tier 3: fall back to embedded demo data
    state.allWorks = loadDemoData();
    setStatus('error', 'MODO DEMO — Portal Indisponivel');
    console.info('[BH Monitor] Using embedded DEMO data.');
  }

  buildStatusFilters();
  updateKPIs();
  applyFilters();

  setLoaderProgress(100, networkTotal > 0 ? 'Pronto!' : 'Modo demonstracao ativado');
  setTimeout(hideLoader, 600);
}

/* ============================================================
   EVENT LISTENERS
   ============================================================ */

const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

DOM.searchInput.addEventListener('input', debounce(() => {
  state.searchQuery = DOM.searchInput.value;
  applyFilters();
}, 280));

DOM.regionalSel.addEventListener('change', () => {
  state.regionalFilter = DOM.regionalSel.value;
  applyFilters();
});

[DOM.btnAll, DOM.btnPublic, DOM.btnLicensed].forEach(btn => {
  btn.addEventListener('click', () => {
    [DOM.btnAll, DOM.btnPublic, DOM.btnLicensed].forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.activeType = btn.dataset.type;
    applyFilters();
  });
});

DOM.retryBtn.addEventListener('click', () => {
  DOM.mapError.classList.add('hidden');
  DOM.mapLoading.style.display = 'flex';
  DOM.mapLoading.classList.remove('fade-out');
  initialise();
});

/* ============================================================
   LAUNCH
   ============================================================ */
initialise();
