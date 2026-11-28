import {
  DEFAULT_SUPPLIERS,
  LOJA_CATEGORIES,
  calcularLucroMargem,
  gerarProximoSku,
  skuJaExiste,
} from "./sku_utils.js?v=2.3.0";
import { apiJson, escapeHtml, formatBrl, showToast } from "./utils.js?v=2.3.0";

const DEFAULT_API_URL =
  "https://script.google.com/macros/s/AKfycbwK6zoPDcH91TFfHZzBCQTsgnul7tTJsdAnVVu_bwCk6AHCxGWpEKm9ByNX5_lx7JN-dQ/exec";
const LEGACY_API_URL =
  "https://script.google.com/macros/s/AKfycbzj7BsmnH8WLBWh1z6iW5yhjDx5WKXVzLnEDoemlVU_i1T1hRuExBz5hyq6BO5QwXWUVw/exec";
const STORAGE_URL_KEY = "loja_itadigital_sheets_api_url";
const STORAGE_PIN_KEY = "loja_itadigital_store_pin";
const MAX_PHOTOS = 6;

const state = {
  apiUrl: "",
  pin: "",
  photos: [], // [{ id, base64, mimeType, dataUrl }] — índice 0 é sempre a foto de capa
  skuManualOverride: false,
  localCatalog: [],
  remoteCatalog: [],
  suppliers: [],
  analyzing: false,
  saving: false,
};

function getApiUrl() {
  const params = new URLSearchParams(window.location.search);
  const paramApi = params.get("api");
  if (paramApi) {
    localStorage.setItem(STORAGE_URL_KEY, paramApi.trim());
    return paramApi.trim();
  }
  const saved = (localStorage.getItem(STORAGE_URL_KEY) || "").trim();
  if (!saved || saved === LEGACY_API_URL) {
    localStorage.setItem(STORAGE_URL_KEY, DEFAULT_API_URL);
    return DEFAULT_API_URL;
  }
  return saved;
}

function getPin() {
  return (localStorage.getItem(STORAGE_PIN_KEY) || "").trim();
}

function parseDecimalInput(raw) {
  const cleaned = String(raw || "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/^R\$/i, "");
  if (!cleaned) return 0;
  let norm = cleaned;
  if (norm.includes(",") && norm.includes(".")) {
    norm = norm.replaceAll(".", "").replace(",", ".");
  } else {
    norm = norm.replace(",", ".");
  }
  const n = Number(norm);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function getAllKnownSkus() {
  const set = new Set();
  for (const c of state.localCatalog) {
    if (c.code) set.add(String(c.code).trim().toUpperCase());
  }
  for (const p of state.remoteCatalog) {
    if (p.sku) set.add(String(p.sku).trim().toUpperCase());
  }
  return Array.from(set);
}

function setStatusPill(text, cls = "") {
  const el = document.getElementById("qr-conn-status");
  if (!el) return;
  el.textContent = text;
  el.className = `qr-status ${cls}`.trim();
}

function setAiBanner(mode, text) {
  const box = document.getElementById("qr-ai-banner");
  const txt = document.getElementById("qr-ai-text");
  if (!box || !txt) return;
  if (!mode) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.className = `ai-banner ${mode}`;
  txt.textContent = text;
}

function renderPhotosUi() {
  const prev = document.getElementById("qr-photo-preview");
  const placeholder = document.getElementById("qr-photo-placeholder");
  const strip = document.getElementById("qr-thumbs-strip");
  const countEl = document.getElementById("qr-photo-count");
  const reanalyzeBtn = document.getElementById("qr-reanalyze-btn");

  if (countEl) countEl.textContent = `${state.photos.length}/${MAX_PHOTOS}`;
  if (reanalyzeBtn) reanalyzeBtn.hidden = state.photos.length === 0;

  if (!state.photos.length) {
    prev.hidden = true;
    prev.src = "";
    placeholder.hidden = false;
    strip.hidden = true;
    strip.innerHTML = "";
    return;
  }

  prev.src = state.photos[0].dataUrl;
  prev.hidden = false;
  placeholder.hidden = true;

  strip.hidden = false;
  strip.innerHTML = state.photos
    .map(
      (ph, idx) => `
      <div class="thumb-item ${idx === 0 ? "is-cover" : ""}" data-photo-idx="${idx}" title="${
        idx === 0 ? "Foto de capa" : "Toque para definir como capa"
      }">
        <img src="${ph.dataUrl}" alt="Foto ${idx + 1}" />
        ${idx === 0 ? `<span class="thumb-cap">CAPA</span>` : ""}
        <button class="thumb-del" type="button" data-del-photo="${idx}" title="Remover foto">×</button>
      </div>`
    )
    .join("");

  strip.querySelectorAll(".thumb-del").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.delPhoto);
      state.photos.splice(idx, 1);
      renderPhotosUi();
      if (!state.photos.length) setAiBanner(null, "");
    });
  });

  strip.querySelectorAll(".thumb-item").forEach((box) => {
    box.addEventListener("click", () => {
      const idx = Number(box.dataset.photoIdx);
      if (idx > 0 && idx < state.photos.length) {
        const [picked] = state.photos.splice(idx, 1);
        state.photos.unshift(picked);
        renderPhotosUi();
        showToast("Foto definida como capa do produto.");
      }
    });
  });
}

function renderCategoriesSelect(selected = "") {
  const sel = document.getElementById("qr-category");
  if (!sel) return;
  const list = [...LOJA_CATEGORIES];
  if (selected && !list.includes(selected) && selected !== "__NEW__") {
    list.unshift(selected);
  }
  sel.innerHTML =
    list.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("") +
    `<option value="__NEW__">+ Nova categoria...</option>`;
  sel.value = selected && list.includes(selected) ? selected : LOJA_CATEGORIES[0];
  document.getElementById("qr-new-cat-wrap").hidden = sel.value !== "__NEW__";
}

function renderSuppliersSelect(keepSelectedId = "") {
  const sel = document.getElementById("qr-supplier");
  if (!sel) return;
  const prev = keepSelectedId || sel.value;
  const merged = [];
  const seen = new Set();

  for (const s of [...state.suppliers, ...DEFAULT_SUPPLIERS]) {
    const key = String(s.name || "").trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(s);
  }

  sel.innerHTML =
    `<option value="">Sem fornecedor / Avulso</option>` +
    merged
      .map(
        (s) =>
          `<option value="${escapeHtml(String(s.id || s.name))}" data-name="${escapeHtml(s.name)}">${escapeHtml(s.name)}${
            s.city_uf ? ` (${escapeHtml(s.city_uf)})` : ""
          }</option>`
      )
      .join("");

  if (prev) {
    const has = Array.from(sel.options).some((o) => o.value === String(prev));
    if (has) sel.value = String(prev);
  }
}

function updateSkuValidationBadge() {
  const skuInput = document.getElementById("qr-sku");
  const badge = document.getElementById("qr-sku-badge");
  if (!skuInput || !badge) return;
  const val = skuInput.value.trim().toUpperCase();
  const known = getAllKnownSkus();
  if (!val) {
    badge.textContent = "Aguardando nome";
    badge.className = "badge";
    return;
  }
  if (skuJaExiste(val, known)) {
    badge.textContent = `Duplicado (${val})`;
    badge.className = "badge badge-dup";
  } else {
    badge.textContent = `Disponível (${val})`;
    badge.className = "badge badge-ok";
  }
}

function refreshSkuFromName(force = false) {
  if (state.skuManualOverride && !force) return;
  const nameVal = document.getElementById("qr-name").value.trim();
  const skuEl = document.getElementById("qr-sku");
  if (!nameVal) {
    if (force) skuEl.value = "";
    updateSkuValidationBadge();
    return;
  }
  skuEl.value = gerarProximoSku(nameVal, getAllKnownSkus());
  updateSkuValidationBadge();
}

function updateLiveProfit() {
  const cost = parseDecimalInput(document.getElementById("qr-cost").value);
  const price = parseDecimalInput(document.getElementById("qr-price").value);
  const { lucro_brl, margem_pct } = calcularLucroMargem(cost, price);
  const profEl = document.getElementById("qr-profit-val");
  const margEl = document.getElementById("qr-margin-val");
  profEl.textContent = formatBrl(lucro_brl);
  profEl.style.color = lucro_brl >= 0 ? "var(--success)" : "var(--danger)";
  margEl.textContent = `${margem_pct}%`;
}

function parseRemotePhotos(p) {
  const list = [];
  if (p.fotos_json) {
    try {
      const arr = typeof p.fotos_json === "string" ? JSON.parse(p.fotos_json) : p.fotos_json;
      if (Array.isArray(arr)) {
        for (const u of arr) {
          if (u) list.push(String(u));
        }
      }
    } catch {
      // ignora JSON inválido
    }
  }
  if (!list.length && p.foto_url) list.push(String(p.foto_url));
  return list;
}

function renderRecentProducts() {
  const wrap = document.getElementById("qr-recent-list");
  const countEl = document.getElementById("qr-recent-count");
  if (!wrap || !countEl) return;

  const bySku = new Map();
  for (const p of state.remoteCatalog) {
    const k = String(p.sku || p.id || "").toUpperCase();
    if (!k) continue;
    const fotos = parseRemotePhotos(p);
    bySku.set(k, {
      sku: p.sku || `#${p.id}`,
      nome: p.nome,
      nicho: p.nicho,
      custo: Number(p.custo_brl || 0),
      preco: Number(p.preco_brl || 0),
      estoque: Number(p.estoque || 0),
      fornecedor: p.fornecedor_nome || "",
      foto: fotos[0] || "",
      fotoCount: fotos.length,
    });
  }
  for (const c of state.localCatalog) {
    const k = String(c.code || c.id || "").toUpperCase();
    if (!k || bySku.has(k)) continue;
    const fotos = Array.isArray(c.image_urls) && c.image_urls.length ? c.image_urls : (c.image_url ? [c.image_url] : []);
    bySku.set(k, {
      sku: c.code || `#${c.id}`,
      nome: c.name,
      nicho: c.category,
      custo: Number(c.unit_cost_brl || 0),
      preco: Number(c.sale_price_brl || 0),
      estoque: Number(c.stock_qty || 0),
      fornecedor: c.supplier_name || "",
      foto: fotos[0] || "",
      fotoCount: fotos.length,
    });
  }

  const list = Array.from(bySku.values()).reverse().slice(0, 15);
  countEl.textContent = String(bySku.size);

  if (!list.length) {
    wrap.innerHTML = `<div style="color:var(--fg-2); font-size:13px;">Nenhum produto cadastrado ainda.</div>`;
    return;
  }

  wrap.innerHTML = list
    .map(
      (item) => `
      <div class="recent-item">
        ${
          item.foto
            ? `<img class="recent-thumb" src="${escapeHtml(item.foto)}" alt="${escapeHtml(item.nome)}" loading="lazy" referrerpolicy="no-referrer" />`
            : `<div class="recent-thumb" style="display:grid;place-items:center;font-size:11px;color:var(--fg-2);">${escapeHtml(item.sku)}</div>`
        }
        <div class="recent-meta">
          <div class="recent-title">
            <span style="color:var(--cyan);font-family:monospace;">${escapeHtml(item.sku)}</span> · ${escapeHtml(item.nome)}
            ${item.fotoCount > 1 ? ` <span class="photo-count-pill">📷 ${item.fotoCount}</span>` : ""}
          </div>
          <div class="recent-sub tnum">
            Compra: ${formatBrl(item.custo)} · Venda: <strong style="color:var(--success);">${formatBrl(item.preco)}</strong> · Estq: ${item.estoque}${
              item.fornecedor ? ` · ${escapeHtml(item.fornecedor)}` : ""
            }
          </div>
        </div>
      </div>`
    )
    .join("");
}

/**
 * Redimensiona e comprime cada foto no celular usando canvas (máx 850px, JPEG 0.76)
 * para enviar até 6 fotos rápidas pelo 4G sem pesar o Apps Script.
 */
function compressImageFile(file, maxDim = 850, quality = 0.76) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > h && w > maxDim) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else if (h >= w && h > maxDim) {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64 = dataUrl.split(",")[1] || "";
        resolve({ dataUrl, base64, mimeType: "image/jpeg" });
      };
      img.onerror = () => reject(new Error("Imagem inválida ou corrompida."));
      img.src = String(reader.result || "");
    };
    reader.onerror = () => reject(new Error("Falha ao ler foto do aparelho."));
    reader.readAsDataURL(file);
  });
}

async function callBackendPost(payload) {
  if (!state.apiUrl) throw new Error("URL do Apps Script não configurada.");
  const res = await fetch(state.apiUrl, {
    method: "POST",
    body: JSON.stringify({ ...payload, pin: state.pin }),
  });
  return res.json();
}

async function loadInitialData() {
  state.apiUrl = getApiUrl();
  state.pin = getPin();

  try {
    const [catRes, supRes] = await Promise.all([apiJson("/api/catalog"), apiJson("/api/suppliers")]);
    state.localCatalog = catRes.items || [];
    state.suppliers = supRes.items || [];
  } catch {
    state.localCatalog = [];
    state.suppliers = [...DEFAULT_SUPPLIERS];
  }
  renderSuppliersSelect();
  renderRecentProducts();

  if (!state.apiUrl) {
    setStatusPill("Offline (sem URL Apps Script)", "warn");
    return;
  }

  try {
    const sep = state.apiUrl.includes("?") ? "&" : "?";
    const url = `${state.apiUrl}${sep}action=get_quick_init&pin=${encodeURIComponent(state.pin)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.pin_required && !data.pin_ok) {
      setStatusPill("Bloqueado por PIN", "warn");
      document.getElementById("qr-pin-backdrop").hidden = false;
      return;
    }

    document.getElementById("qr-pin-backdrop").hidden = true;
    state.remoteCatalog = Array.isArray(data.produtos) ? data.produtos : [];
    if (Array.isArray(data.suppliers) && data.suppliers.length) {
      state.suppliers = data.suppliers;
    }
    renderSuppliersSelect();
    renderRecentProducts();
    updateSkuValidationBadge();

    if (data.gemini_configured === false) {
      setStatusPill("Planilha OK · Falta chave Gemini", "warn");
    } else {
      setStatusPill("Conectado (Planilha + Drive + IA)", "ok");
    }
  } catch {
    setStatusPill("Planilha offline (modo local)", "warn");
  }
}

async function runAiAnalysis() {
  if (!state.photos.length) return;
  if (!state.apiUrl) {
    setAiBanner("warn", "Sem URL da nuvem: preencha os campos manualmente.");
    return;
  }

  state.analyzing = true;
  document.getElementById("qr-reanalyze-btn").hidden = false;
  setAiBanner("loading", `Analisando ${state.photos.length} foto(s) com Gemini IA...`);

  try {
    const res = await callBackendPost({
      action: "analyze_photo",
      images: state.photos.map((p) => ({ base64: p.base64, mime_type: p.mimeType })),
      image_base64: state.photos[0].base64,
      mime_type: state.photos[0].mimeType,
      categories: LOJA_CATEGORIES,
    });

    if (res.pin_required && !res.pin_ok) {
      setAiBanner("warn", "PIN necessário para usar a IA.");
      document.getElementById("qr-pin-backdrop").hidden = false;
      return;
    }

    if (!res.ok || !res.extracted) {
      throw new Error(res.error || "IA não conseguiu ler a imagem.");
    }

    const ex = res.extracted;
    if (ex.nome) document.getElementById("qr-name").value = ex.nome;
    if (ex.descricao) document.getElementById("qr-description").value = ex.descricao;
    if (ex.categoria) renderCategoriesSelect(ex.categoria);
    if (ex.subcategoria) document.getElementById("qr-subcategory").value = ex.subcategoria;
    if (ex.item_type === "3d" || ex.item_type === "revenda") {
      document.getElementById("qr-item-type").value = ex.item_type;
    }

    state.skuManualOverride = false;
    const skuLocal = gerarProximoSku(document.getElementById("qr-name").value, getAllKnownSkus());
    const chosenSku =
      res.sku_sugerido && !skuJaExiste(res.sku_sugerido, getAllKnownSkus()) ? res.sku_sugerido : skuLocal;
    document.getElementById("qr-sku").value = chosenSku;
    updateSkuValidationBadge();

    setAiBanner("ok", "IA preencheu! Adicione mais fotos ou informe compra, venda e fornecedor.");
  } catch (err) {
    setAiBanner("warn", `IA indisponível (${err.message}). Preencha manualmente.`);
  } finally {
    state.analyzing = false;
  }
}

async function handleSelectedPhotos(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;

  const wasEmpty = state.photos.length === 0;
  const slotsLeft = MAX_PHOTOS - state.photos.length;
  if (slotsLeft <= 0) {
    showToast(`Limite máximo de ${MAX_PHOTOS} fotos por produto atingido.`);
    return;
  }

  const toProcess = files.slice(0, slotsLeft);
  if (files.length > slotsLeft) {
    showToast(`Apenas as primeiras ${slotsLeft} foto(s) foram adicionadas (limite ${MAX_PHOTOS}).`);
  }

  try {
    for (const file of toProcess) {
      const compressed = await compressImageFile(file, 850, 0.76);
      state.photos.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        base64: compressed.base64,
        mimeType: compressed.mimeType,
        dataUrl: compressed.dataUrl,
      });
    }
    renderPhotosUi();

    if (wasEmpty) {
      await runAiAnalysis();
    } else {
      setAiBanner("ok", `${state.photos.length} fotos anexadas! Toque em "↻ Analisar todas c/ IA" se quiser atualizar a descrição.`);
    }
  } catch (err) {
    showToast(err.message || "Erro ao carregar foto(s).");
  }
}

function resetFormForNextPhoto() {
  const keptSupplier = document.getElementById("qr-supplier").value;
  state.photos = [];
  state.skuManualOverride = false;

  document.getElementById("qr-camera-input").value = "";
  document.getElementById("qr-gallery-input").value = "";
  renderPhotosUi();
  setAiBanner(null, "");

  document.getElementById("qr-name").value = "";
  document.getElementById("qr-sku").value = "";
  document.getElementById("qr-subcategory").value = "";
  document.getElementById("qr-description").value = "";
  document.getElementById("qr-cost").value = "0";
  document.getElementById("qr-price").value = "";
  document.getElementById("qr-stock").value = "1";
  document.getElementById("qr-new-cat-input").value = "";
  renderCategoriesSelect(LOJA_CATEGORIES[0]);
  renderSuppliersSelect(keptSupplier);
  updateSkuValidationBadge();
  updateLiveProfit();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function saveProduct(goToNext) {
  if (state.saving) return;

  const nome = document.getElementById("qr-name").value.trim();
  const sku = document.getElementById("qr-sku").value.trim().toUpperCase();
  const catSel = document.getElementById("qr-category").value;
  const categoria =
    catSel === "__NEW__"
      ? document.getElementById("qr-new-cat-input").value.trim() || "Presentes Personalizados & Kits"
      : catSel;
  const subcategoria = document.getElementById("qr-subcategory").value.trim();
  const descricao = document.getElementById("qr-description").value.trim();
  const itemType = document.getElementById("qr-item-type").value;
  const custo = parseDecimalInput(document.getElementById("qr-cost").value);
  const preco = parseDecimalInput(document.getElementById("qr-price").value);
  const estoque = Math.max(0, Number(document.getElementById("qr-stock").value || 0));

  const supSel = document.getElementById("qr-supplier");
  const selectedOpt = supSel.options[supSel.selectedIndex];
  const fornecedorId = supSel.value || "";
  const fornecedorNome = selectedOpt && supSel.value ? selectedOpt.dataset.name || selectedOpt.textContent : "";

  if (!nome) {
    showToast("Informe o nome do produto.");
    document.getElementById("qr-name").focus();
    return;
  }
  if (!sku) {
    showToast("Informe ou gere o SKU.");
    document.getElementById("qr-sku").focus();
    return;
  }
  if (skuJaExiste(sku, getAllKnownSkus())) {
    showToast(`O SKU ${sku} já existe! Clique em ↻ Gerar ou ajuste o número.`);
    document.getElementById("qr-sku").focus();
    return;
  }
  if (preco <= 0) {
    showToast("Informe o preço de venda maior que zero.");
    document.getElementById("qr-price").focus();
    return;
  }

  state.saving = true;
  const stayBtn = document.getElementById("qr-save-stay-btn");
  const nextBtn = document.getElementById("qr-save-next-btn");
  stayBtn.disabled = true;
  nextBtn.disabled = true;
  nextBtn.textContent = state.photos.length > 1 ? `Enviando ${state.photos.length} fotos...` : "Salvando...";

  try {
    let driveImageUrls = [];
    let remoteSaved = null;

    if (state.apiUrl) {
      const res = await callBackendPost({
        action: "quick_add_produto",
        nome,
        sku,
        categoria,
        subcategoria,
        descricao,
        item_type: itemType,
        custo_brl: custo,
        preco_brl: preco,
        estoque,
        fornecedor_id: fornecedorId,
        fornecedor_nome: fornecedorNome,
        images: state.photos.map((p) => ({ base64: p.base64, mime_type: p.mimeType })),
        image_base64: state.photos[0]?.base64 || "",
        mime_type: state.photos[0]?.mimeType || "image/jpeg",
      });

      if (res.pin_required && !res.pin_ok) {
        document.getElementById("qr-pin-backdrop").hidden = false;
        throw new Error("PIN da loja inválido ou necessário.");
      }
      if (!res.ok) {
        throw new Error(res.error || "Erro ao salvar na Planilha Google.");
      }
      if (Array.isArray(res.image_urls) && res.image_urls.length) {
        driveImageUrls = res.image_urls;
      } else if (res.image_url) {
        driveImageUrls = [res.image_url];
      }
      remoteSaved = res.produto || null;
    }

    const finalUrls = driveImageUrls.length ? driveImageUrls : state.photos.map((p) => p.dataUrl);

    const localCreated = await apiJson("/api/catalog", {
      method: "POST",
      body: JSON.stringify({
        code: sku,
        name: nome,
        category: categoria,
        subcategory: subcategoria,
        description: descricao,
        notes: descricao,
        item_type: itemType,
        pricing_mode: "manual",
        unit_cost_brl: custo,
        sale_price_brl: preco,
        stock_qty: estoque,
        supplier_id: fornecedorId || null,
        supplier_name: fornecedorNome,
        image_url: finalUrls[0] || "",
        image_urls: finalUrls,
      }),
    });

    state.localCatalog.unshift(localCreated);
    if (remoteSaved) state.remoteCatalog.push(remoteSaved);
    renderRecentProducts();

    showToast(
      `Produto ${sku} salvo${finalUrls.length > 1 ? ` com ${finalUrls.length} fotos` : ""}${
        driveImageUrls.length ? " (Planilha + Drive)" : " (Local)"
      }!`
    );

    if (goToNext) {
      resetFormForNextPhoto();
    } else {
      updateSkuValidationBadge();
    }
  } catch (err) {
    showToast("Erro: " + (err.message || "Falha ao salvar"));
  } finally {
    state.saving = false;
    stayBtn.disabled = false;
    nextBtn.disabled = false;
    nextBtn.textContent = "Salvar e Próxima Foto →";
  }
}

function bindEvents() {
  renderCategoriesSelect(LOJA_CATEGORIES[0]);
  renderPhotosUi();

  document.getElementById("qr-take-photo-btn").addEventListener("click", () => {
    document.getElementById("qr-camera-input").click();
  });
  document.getElementById("qr-pick-gallery-btn").addEventListener("click", () => {
    document.getElementById("qr-gallery-input").click();
  });
  document.getElementById("qr-camera-input").addEventListener("change", (e) => {
    handleSelectedPhotos(e.target.files);
    e.target.value = "";
  });
  document.getElementById("qr-gallery-input").addEventListener("change", (e) => {
    handleSelectedPhotos(e.target.files);
    e.target.value = "";
  });
  document.getElementById("qr-reanalyze-btn").addEventListener("click", runAiAnalysis);

  document.getElementById("qr-name").addEventListener("input", () => refreshSkuFromName(false));
  document.getElementById("qr-sku").addEventListener("input", (e) => {
    state.skuManualOverride = e.target.value.trim().length > 0;
    updateSkuValidationBadge();
  });
  document.getElementById("qr-regen-sku-btn").addEventListener("click", () => {
    state.skuManualOverride = false;
    refreshSkuFromName(true);
  });

  document.getElementById("qr-category").addEventListener("change", (e) => {
    document.getElementById("qr-new-cat-wrap").hidden = e.target.value !== "__NEW__";
  });

  document.getElementById("qr-cost").addEventListener("input", updateLiveProfit);
  document.getElementById("qr-price").addEventListener("input", updateLiveProfit);

  document.querySelectorAll("[data-markup]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cost = parseDecimalInput(document.getElementById("qr-cost").value);
      if (cost <= 0) {
        showToast("Digite o preço de compra primeiro.");
        document.getElementById("qr-cost").focus();
        return;
      }
      const mult = 1 + Number(btn.dataset.markup) / 100;
      const suggested = Math.round(cost * mult * 100) / 100;
      document.getElementById("qr-price").value = suggested.toFixed(2).replace(".", ",");
      updateLiveProfit();
    });
  });

  document.getElementById("qr-round90-btn").addEventListener("click", () => {
    const cur = parseDecimalInput(document.getElementById("qr-price").value);
    if (cur <= 0) return;
    const rounded = Math.max(0.9, Math.floor(cur) + 0.9);
    document.getElementById("qr-price").value = rounded.toFixed(2).replace(".", ",");
    updateLiveProfit();
  });

  document.getElementById("qr-stock-minus").addEventListener("click", () => {
    const el = document.getElementById("qr-stock");
    el.value = String(Math.max(0, Number(el.value || 0) - 1));
  });
  document.getElementById("qr-stock-plus").addEventListener("click", () => {
    const el = document.getElementById("qr-stock");
    el.value = String(Math.max(0, Number(el.value || 0) + 1));
  });

  document.getElementById("qr-toggle-new-sup-btn").addEventListener("click", () => {
    const box = document.getElementById("qr-new-sup-box");
    box.hidden = !box.hidden;
    if (!box.hidden) document.getElementById("qr-new-sup-name").focus();
  });
  document.getElementById("qr-cancel-sup-btn").addEventListener("click", () => {
    document.getElementById("qr-new-sup-box").hidden = true;
  });
  document.getElementById("qr-save-sup-btn").addEventListener("click", async () => {
    const name = document.getElementById("qr-new-sup-name").value.trim();
    const whatsapp = document.getElementById("qr-new-sup-wa").value.trim();
    const city_uf = document.getElementById("qr-new-sup-city").value.trim();
    if (!name) {
      showToast("Informe o nome do fornecedor.");
      return;
    }
    try {
      let supCreated = null;
      if (state.apiUrl) {
        const res = await callBackendPost({
          action: "quick_add_supplier",
          name,
          whatsapp,
          city_uf,
        });
        if (res.ok && res.supplier) supCreated = res.supplier;
      }
      const localSup = await apiJson("/api/suppliers", {
        method: "POST",
        body: JSON.stringify({ name, whatsapp, city_uf }),
      });
      const finalSup = supCreated || localSup;
      state.suppliers.unshift(finalSup);
      renderSuppliersSelect(String(finalSup.id || finalSup.name));
      document.getElementById("qr-new-sup-name").value = "";
      document.getElementById("qr-new-sup-wa").value = "";
      document.getElementById("qr-new-sup-city").value = "";
      document.getElementById("qr-new-sup-box").hidden = true;
      showToast(`Fornecedor "${name}" salvo e selecionado!`);
    } catch (err) {
      showToast("Erro ao salvar fornecedor: " + err.message);
    }
  });

  document.getElementById("qr-save-stay-btn").addEventListener("click", () => saveProduct(false));
  document.getElementById("qr-save-next-btn").addEventListener("click", () => saveProduct(true));
  document.getElementById("qr-sync-now-btn").addEventListener("click", loadInitialData);

  document.getElementById("qr-pin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const entered = document.getElementById("qr-pin-input").value.trim();
    const errEl = document.getElementById("qr-pin-error");
    errEl.hidden = true;
    state.pin = entered;
    try {
      const res = await callBackendPost({ action: "verify_pin", pin: entered });
      if (!res.ok) {
        errEl.textContent = res.error || "PIN incorreto.";
        errEl.hidden = false;
        return;
      }
      localStorage.setItem(STORAGE_PIN_KEY, entered);
      document.getElementById("qr-pin-backdrop").hidden = true;
      showToast("Aparelho desbloqueado!");
      await loadInitialData();
    } catch (err) {
      errEl.textContent = "Falha ao validar PIN: " + err.message;
      errEl.hidden = false;
    }
  });

  document.getElementById("qr-open-config-btn").addEventListener("click", () => {
    document.getElementById("qr-cfg-url").value = state.apiUrl || DEFAULT_API_URL;
    document.getElementById("qr-cfg-pin").value = state.pin || "";
    document.getElementById("qr-config-backdrop").hidden = false;
  });
  document.getElementById("qr-cfg-close-btn").addEventListener("click", () => {
    document.getElementById("qr-config-backdrop").hidden = true;
  });
  document.getElementById("qr-config-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const newUrl = document.getElementById("qr-cfg-url").value.trim();
    const newPin = document.getElementById("qr-cfg-pin").value.trim();
    localStorage.setItem(STORAGE_URL_KEY, newUrl);
    localStorage.setItem(STORAGE_PIN_KEY, newPin);
    document.getElementById("qr-config-backdrop").hidden = true;
    showToast("Configuração salva!");
    await loadInitialData();
  });
}

bindEvents();
loadInitialData();
