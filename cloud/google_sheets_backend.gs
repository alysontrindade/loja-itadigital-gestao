/**
 * Backend Serverless em Planilha Google (Google Apps Script)
 * Sistema Unificado: Loja ItaDigital & Ita Arte 3D (GitHub Pages + Cadastro Rápido Mobile + Robô Local 06h)
 *
 * COMO ATUALIZAR E CONFIGURAR:
 * 1. Cole todo este arquivo no seu projeto do Google Apps Script.
 * 2. Execute uma vez `configurarModuloFoto("SUA_CHAVE_GEMINI_AQUI", "SEU_PIN_4_A_6_DIGITOS")`
 *    (ou preencha as linhas em `ativarComMinhaConfiguracao()` e execute essa função 1 vez).
 * 3. Clique em "Implantar" > "Gerenciar implantações" > Editar (ícone lápis) > Versão: "Nova versão" > "Implantar".
 *    (Mantendo a implantação existente, a URL /exec continua exatamente a mesma!)
 */

const PROP_SHEET_ID = "LOJA_ITADIGITAL_SHEET_ID";
const PROP_GEMINI_KEY = "GEMINI_API_KEY";
const PROP_STORE_PIN = "STORE_PIN";
const PROP_PHOTOS_FOLDER = "DRIVE_PHOTOS_FOLDER_ID";
const PROP_BAMBU_TOKEN = "BAMBU_ACCESS_TOKEN";
const PROP_ANYCUBIC_TOKEN = "ANYCUBIC_WEB_TOKEN";
const PROP_PRINTER_BRIDGE_URL = "PRINTER_BRIDGE_URL";

const DEFAULT_CATEGORIES = [
  "Celulares & Acessórios",
  "Áudio & Eletrônicos",
  "Térmicos & Hidratação",
  "Perfumaria & Beleza",
  "Óculos & Variedades",
  "Brinquedos & Gadgets",
  "Papelaria & Escritório",
  "Pet (Mimos & Brinquedos)",
  "Presentes Personalizados & Kits",
  "Impressão 3D & Decoração",
  "Casa Prática & Utilidades",
  "Gamer & Setup",
  "Religioso & Devocional",
  "Lembrancinhas & Eventos",
  "Brindes & Comércio Local"
];

/**
 * Edite os dois valores abaixo e execute esta função 1 vez no editor do Apps Script
 * para salvar com segurança sua chave do Gemini e o PIN da loja.
 */
function ativarComMinhaConfiguracao() {
  const SUA_CHAVE_GEMINI = ""; // Cole sua chave do Google AI Studio (https://aistudio.google.com/apikey)
  const SEU_PIN_LOJA = "1234"; // Defina um PIN de 4 a 6 dígitos para o celular
  return configurarModuloFoto(SUA_CHAVE_GEMINI, SEU_PIN_LOJA);
}

function configurarModuloFoto(geminiApiKey, storePin) {
  const props = PropertiesService.getScriptProperties();
  if (geminiApiKey && String(geminiApiKey).trim()) {
    props.setProperty(PROP_GEMINI_KEY, String(geminiApiKey).trim());
  }
  if (storePin !== undefined && storePin !== null && String(storePin).trim() !== "") {
    props.setProperty(PROP_STORE_PIN, String(storePin).trim());
  }
  const ss = _getOrCreateSpreadsheet();
  const folder = _getOrCreatePhotosFolder();
  const info = {
    ok: true,
    sheet_url: ss.getUrl(),
    photos_folder_url: folder.getUrl(),
    gemini_configured: Boolean(props.getProperty(PROP_GEMINI_KEY)),
    pin_configured: Boolean(props.getProperty(PROP_STORE_PIN))
  };
  Logger.log(JSON.stringify(info));
  return info;
}

function _getOrCreateSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty(PROP_SHEET_ID);
  let ss = null;
  if (ssId) {
    try {
      ss = SpreadsheetApp.openById(ssId);
    } catch (err) {
      ss = null;
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create("Banco de Dados — Loja ItaDigital & Hub 3D (GitHub Pages)");
    props.setProperty(PROP_SHEET_ID, ss.getId());
  }
  _garantirAbas(ss);
  return ss;
}

function _getOrCreatePhotosFolder() {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty(PROP_PHOTOS_FOLDER);
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (err) {
      folderId = null;
    }
  }
  const nome = "Fotos_Produtos_ItaArte3D";
  const found = DriveApp.getFoldersByName(nome);
  const folder = found.hasNext() ? found.next() : DriveApp.createFolder(nome);
  props.setProperty(PROP_PHOTOS_FOLDER, folder.getId());
  return folder;
}

function _garantirAbas(ss) {
  const esquemas = {
    Ideias_Impressao: [
      "id", "termo_ideia", "observacoes", "status",
      "preco_min_brl", "preco_medio_brl", "preco_max_brl", "preco_sugerido_brl",
      "dimensao_mercado_mm", "dimensao_fatiada_mm", "gramas_estimadas",
      "tempo_estimado_min", "modelo_url", "links_json", "resumo_analise",
      "criado_em", "processado_em"
    ],
    Produtos: [
      "id", "sku", "nome", "nicho", "custo_brl", "preco_brl", "estoque", "estoque_min", "atualizado_em",
      "descricao", "subcategoria", "fornecedor_id", "fornecedor_nome", "foto_url", "item_type", "dimensoes_cm",
      "fotos_json"
    ],
    Vendas: [
      "id", "data", "cliente", "canal", "pagamento", "total_brl", "itens_resumo"
    ],
    Clientes: [
      "id", "name", "whatsapp", "email", "city", "birthday", "notes", "created_at", "updated_at"
    ],
    Cotacoes_3D: [
      "id", "code", "customer_name", "customer_whatsapp", "title", "quantity",
      "grams", "time_min", "unit_cost_brl", "unit_price_brl", "total_price_brl",
      "estimated_profit_brl", "lead_days", "status", "notes", "created_at"
    ],
    Pedidos_Vendas: [
      "id", "item_name", "customer_name", "customer_whatsapp", "channel",
      "quantity", "unit_price_brl", "discount_brl", "freight_brl", "total_price_brl",
      "payment_status", "fulfillment_status", "notes", "created_at"
    ],
    Fila_3D: [
      "id", "title", "status", "priority", "target_type", "customer_name",
      "printer_name", "spool_label", "rubric_name", "quantity",
      "estimated_grams", "estimated_time_min", "slicing_notes", "notes", "updated_at", "extra_json"
    ],
    Fornecedores: [
      "id", "name", "type", "contact", "whatsapp", "site", "city_uf",
      "lead_days", "min_order_brl", "notes"
    ],
    ERP_Backup_KV: ["chave", "valor_json", "atualizado_em"],
    Config: ["chave", "valor"]
  };

  Object.keys(esquemas).forEach(function(nomeAba) {
    const esperado = esquemas[nomeAba];
    let sh = ss.getSheetByName(nomeAba);
    if (!sh) {
      sh = ss.insertSheet(nomeAba);
    }
    if (sh.getLastRow() === 0) {
      sh.appendRow(esperado);
      sh.getRange(1, 1, 1, esperado.length).setFontWeight("bold");
      sh.setFrozenRows(1);
    } else {
      const lastCol = Math.max(1, sh.getLastColumn());
      const atual = sh.getRange(1, 1, 1, lastCol).getValues()[0];
      const faltantes = esperado.filter(function(col) { return atual.indexOf(col) === -1; });
      if (faltantes.length > 0) {
        sh.getRange(1, lastCol + 1, 1, faltantes.length).setValues([faltantes]).setFontWeight("bold");
      }
    }
  });

  const padrao = ss.getSheetByName("Página1") || ss.getSheetByName("Sheet1");
  if (padrao && ss.getSheets().length > 1) {
    try { ss.deleteSheet(padrao); } catch (e) {}
  }
}

function inicializarBancoPlanilha() {
  const ss = _getOrCreateSpreadsheet();
  Logger.log("PLANILHA_URL: " + ss.getUrl());
  Logger.log("PLANILHA_ID: " + ss.getId());
  return ss.getUrl();
}

function _sheetToObjects(sh) {
  if (!sh) return [];
  const rows = sh.getDataRange().getValues();
  if (rows.length <= 1) return [];
  const headers = rows[0];
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = rows[i][j];
    }
    out.push(obj);
  }
  return out;
}

function _parseTimeMs(raw) {
  if (!raw) return 0;
  const ms = Date.parse(String(raw));
  return isNaN(ms) ? 0 : ms;
}

function _getBackupKv(ss, key) {
  const sh = ss.getSheetByName("ERP_Backup_KV");
  if (!sh) return null;
  const rows = _sheetToObjects(sh);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i].chave || "") === String(key)) {
      try {
        return JSON.parse(String(rows[i].valor_json || "null"));
      } catch (err) {
        return null;
      }
    }
  }
  return null;
}

function _setBackupKv(ss, key, valObj) {
  const sh = ss.getSheetByName("ERP_Backup_KV");
  if (!sh) return;
  const jsonStr = JSON.stringify(valObj || {});
  const now = new Date().toISOString();
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || "") === String(key)) {
      sh.getRange(i + 1, 2, 1, 2).setValues([[jsonStr, now]]);
      return;
    }
  }
  sh.appendRow([key, jsonStr, now]);
}

function _mergeSheetRows(ss, sheetName, incomingList, deletedList, keyFn, rowMapper, timeFn) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh) return { count: 0, items: [] };

  const existing = _sheetToObjects(sh);
  const delMap = {};
  (Array.isArray(deletedList) ? deletedList : []).forEach(function(entry) {
    const id = entry && typeof entry === "object" ? String(entry.id || "") : String(entry || "");
    if (id) delMap[id] = entry && typeof entry === "object" ? _parseTimeMs(entry.deleted_at) : 0;
  });

  const mergedMap = {};
  const orderedKeys = [];

  existing.forEach(function(item) {
    const k = String(keyFn(item) || "");
    if (!k) return;
    const itemId = String(item.id || "");
    if (itemId && Object.prototype.hasOwnProperty.call(delMap, itemId)) {
      const tMs = timeFn ? _parseTimeMs(timeFn(item)) : 0;
      if (!delMap[itemId] || !tMs || delMap[itemId] >= tMs) return;
    }
    mergedMap[k] = item;
    orderedKeys.push(k);
  });

  (Array.isArray(incomingList) ? incomingList : []).forEach(function(item) {
    if (!item || typeof item !== "object") return;
    const k = String(keyFn(item) || "");
    if (!k) return;
    if (!Object.prototype.hasOwnProperty.call(mergedMap, k)) {
      mergedMap[k] = item;
      orderedKeys.push(k);
    } else {
      const prev = mergedMap[k];
      const prevT = timeFn ? _parseTimeMs(timeFn(prev)) : 0;
      const incT = timeFn ? _parseTimeMs(timeFn(item)) : 0;
      if (incT >= prevT) {
        mergedMap[k] = item;
      }
    }
  });

  const mergedItems = orderedKeys.map(function(k) { return mergedMap[k]; });
  const cols = sh.getLastColumn();
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, cols).clearContent();
  }
  const rows = mergedItems.map(rowMapper);
  if (rows.length > 0) {
    sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
  return { count: rows.length, items: mergedItems };
}

function _replaceSheetRows(ss, sheetName, list, rowMapper) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh) return 0;
  const cols = sh.getLastColumn();
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, cols).clearContent();
  }
  const rows = (Array.isArray(list) ? list : []).map(rowMapper);
  if (rows.length > 0) {
    sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  }
  return rows.length;
}

function _jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function _checkPin(pin) {
  const saved = String(PropertiesService.getScriptProperties().getProperty(PROP_STORE_PIN) || "").trim();
  if (!saved) {
    return { ok: true, pin_required: false, pin_not_configured: true };
  }
  const provided = String(pin || "").trim();
  if (provided === saved) {
    return { ok: true, pin_required: true, pin_ok: true };
  }
  return { ok: false, pin_required: true, pin_ok: false, error: "PIN da loja incorreto ou não informado." };
}

function _stripAccentsServer(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function _gerarIniciaisSkuServer(nome) {
  const stopwords = {
    de: 1, da: 1, "do": 1, das: 1, dos: 1, e: 1, em: 1, na: 1, no: 1, nas: 1, nos: 1,
    com: 1, sem: 1, para: 1, pra: 1, por: 1, a: 1, o: 1, as: 1, os: 1,
    um: 1, uma: 1, uns: 1, umas: 1, c: 1, p: 1, n: 1
  };
  const clean = _stripAccentsServer(nome).toUpperCase().replace(/[^A-Z0-9\s]/g, " ").trim();
  if (!clean) return "PR";
  const rawWords = clean.split(/\s+/).filter(Boolean);
  const relevant = [];
  for (let i = 0; i < rawWords.length; i++) {
    const w = rawWords[i];
    if (stopwords[w.toLowerCase()]) continue;
    const lettersOnly = w.replace(/[^A-Z]/g, "");
    if (!lettersOnly) continue;
    if (/^\d+[A-Z]{1,2}$/.test(w) && relevant.length >= 1) continue;
    relevant.push(lettersOnly);
  }
  if (relevant.length >= 2) return relevant[0].charAt(0) + relevant[1].charAt(0);
  if (relevant.length === 1) {
    return relevant[0].length >= 2 ? relevant[0].slice(0, 2) : (relevant[0].charAt(0) + "X");
  }
  return "PR";
}

function _listExistingSkus(sh) {
  const list = _sheetToObjects(sh);
  return list.map(function(p) { return String(p.sku || "").trim().toUpperCase(); }).filter(Boolean);
}

function _gerarProximoSkuServer(sh, nome) {
  const prefix = _gerarIniciaisSkuServer(nome);
  const existing = _listExistingSkus(sh);
  const rx = new RegExp("^" + prefix + "(\\d+)$", "i");
  let maxNum = 0;
  for (let i = 0; i < existing.length; i++) {
    const m = existing[i].match(rx);
    if (m) {
      const n = Number(m[1]);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  const suffix = next < 100 ? ("0" + next).slice(-2) : String(next);
  return prefix + suffix;
}

function _nextNumericId(sh) {
  const rows = _sheetToObjects(sh);
  let maxId = 0;
  for (let i = 0; i < rows.length; i++) {
    const n = Number(rows[i].id || 0);
    if (!isNaN(n) && n > maxId) maxId = n;
  }
  return maxId + 1;
}

function _savePhotoToDrive(base64Data, mimeType, fileName) {
  const folder = _getOrCreatePhotosFolder();
  const cleanB64 = String(base64Data || "").replace(/^data:[^;]+;base64,/, "");
  const bytes = Utilities.base64Decode(cleanB64);
  const ext = (mimeType || "").indexOf("png") >= 0 ? "png" : "jpg";
  const safeName = String(fileName || ("produto_" + Date.now())).replace(/[^a-zA-Z0-9_-]/g, "_") + "." + ext;
  const blob = Utilities.newBlob(bytes, mimeType || "image/jpeg", safeName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fid = file.getId();
  return {
    fileId: fid,
    viewUrl: "https://lh3.googleusercontent.com/d/" + fid + "=w800"
  };
}

function _normalizeImageInputs(body) {
  const out = [];
  if (Array.isArray(body.images)) {
    for (let i = 0; i < body.images.length && out.length < 6; i++) {
      const it = body.images[i];
      if (!it) continue;
      const raw = typeof it === "string" ? it : (it.base64 || it.image_base64 || "");
      const clean = String(raw).replace(/^data:[^;]+;base64,/, "").trim();
      if (!clean) continue;
      out.push({
        base64: clean,
        mime_type: (typeof it === "object" && it.mime_type) ? it.mime_type : (body.mime_type || "image/jpeg")
      });
    }
  }
  if (!out.length && body.image_base64) {
    const cleanSingle = String(body.image_base64).replace(/^data:[^;]+;base64,/, "").trim();
    if (cleanSingle) {
      out.push({ base64: cleanSingle, mime_type: body.mime_type || "image/jpeg" });
    }
  }
  return out;
}

function _analyzeWithGemini(imagesInput, mimeType, categories) {
  const apiKey = String(PropertiesService.getScriptProperties().getProperty(PROP_GEMINI_KEY) || "").trim();
  if (!apiKey) {
    throw new Error("Chave GEMINI_API_KEY ainda não configurada no Apps Script. Execute configurarModuloFoto().");
  }
  const images = Array.isArray(imagesInput)
    ? imagesInput
    : [{ base64: String(imagesInput || "").replace(/^data:[^;]+;base64,/, ""), mime_type: mimeType || "image/jpeg" }];
  const cats = Array.isArray(categories) && categories.length ? categories : DEFAULT_CATEGORIES;

  const promptText =
    "Você é um assistente de cadastro de produtos de uma loja brasileira de presentes, variedades, eletrônicos, perfumaria, óculos, brinquedos e impressão 3D (Ita Arte 3D, em Itamarandiba-MG).\n" +
    "Analise todas as fotos enviadas deste mesmo produto (pode haver frente, verso, rótulo, embalagem e detalhes) e devolva APENAS um JSON válido com:\n" +
    "- nome: nome curto, comercial e claro em Português com 2 a 5 palavras (ex: 'Copo Térmico Inox 1200ml', 'Fone Bluetooth TWS M90', 'Óculos de Sol Polarizado', 'Perfume Feminino Floral').\n" +
    "- descricao: descrição comercial curta em Português (1 a 2 frases) destacando características visíveis e utilidade/presente.\n" +
    "- categoria: escolha EXATAMENTE UMA opção desta lista oficial: " + JSON.stringify(cats) + ".\n" +
    "- subcategoria: subcategoria curta em Português (ex: 'Copos & Garrafas', 'Fones Sem Fio', 'Articulados 3D', 'Presentes Femininos').\n" +
    "- item_type: '3d' se parecer uma peça de impressão 3D (filamento em camadas) ou 'revenda' se for produto industrializado/loja.\n" +
    "- tags: array com 3 palavras-chave curtas.";

  const parts = [{ text: promptText }];
  for (let i = 0; i < images.length; i++) {
    const cleanB64 = String(images[i].base64 || "").replace(/^data:[^;]+;base64,/, "");
    if (!cleanB64) continue;
    parts.push({ inline_data: { mime_type: images[i].mime_type || mimeType || "image/jpeg", data: cleanB64 } });
  }

  const payload = {
    contents: [
      {
        parts: parts
      }
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json"
    }
  };

  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  let lastErr = "Falha desconhecida ao consultar Gemini.";

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(apiKey);
    const res = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    const rawText = res.getContentText();
    if (code >= 200 && code < 300) {
      const parsed = JSON.parse(rawText);
      const txt = parsed && parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content &&
        parsed.candidates[0].content.parts && parsed.candidates[0].content.parts[0] &&
        parsed.candidates[0].content.parts[0].text;
      if (!txt) {
        lastErr = "Gemini retornou resposta vazia.";
        continue;
      }
      const cleanJson = String(txt).replace(/```json/gi, "").replace(/```/g, "").trim();
      return JSON.parse(cleanJson);
    }
    lastErr = "Gemini (" + model + ") HTTP " + code + ": " + rawText.slice(0, 260);
  }
  throw new Error(lastErr);
}

function doGet(e) {
  const ss = _getOrCreateSpreadsheet();
  const action = (e && e.parameter && e.parameter.action) || "dashboard";
  const pin = (e && e.parameter && e.parameter.pin) || "";

  if (action === "get_quick_init") {
    const pinCheck = _checkPin(pin);
    const geminiConfigured = Boolean(PropertiesService.getScriptProperties().getProperty(PROP_GEMINI_KEY));
    if (!pinCheck.ok) {
      return _jsonResponse({
        ok: true,
        pin_required: true,
        pin_ok: false,
        gemini_configured: geminiConfigured,
        produtos: [],
        suppliers: []
      });
    }
    return _jsonResponse({
      ok: true,
      pin_required: pinCheck.pin_required,
      pin_ok: true,
      pin_not_configured: Boolean(pinCheck.pin_not_configured),
      gemini_configured: geminiConfigured,
      sheet_url: ss.getUrl(),
      produtos: _sheetToObjects(ss.getSheetByName("Produtos")),
      suppliers: _sheetToObjects(ss.getSheetByName("Fornecedores"))
    });
  }

  if (action === "list_ideias") {
    return _jsonResponse({ ok: true, sheet_url: ss.getUrl(), ideias: _sheetToObjects(ss.getSheetByName("Ideias_Impressao")) });
  }
  if (action === "list_produtos") {
    return _jsonResponse({ ok: true, produtos: _sheetToObjects(ss.getSheetByName("Produtos")) });
  }
  if (action === "list_vendas") {
    return _jsonResponse({ ok: true, vendas: _sheetToObjects(ss.getSheetByName("Vendas")) });
  }
  if (action === "get_printer_telemetry") {
    const forceRefresh = String((e && e.parameter && e.parameter.refresh) || "1") !== "0";
    return _jsonResponse(_getLivePrinterTelemetry(ss, forceRefresh));
  }
  if (action === "get_erp_bundle") {
    return _jsonResponse({
      ok: true,
      sheet_url: ss.getUrl(),
      customers: _sheetToObjects(ss.getSheetByName("Clientes")),
      quotes: _sheetToObjects(ss.getSheetByName("Cotacoes_3D")),
      sales: _sheetToObjects(ss.getSheetByName("Pedidos_Vendas")),
      jobs: _sheetToObjects(ss.getSheetByName("Fila_3D")),
      suppliers: _sheetToObjects(ss.getSheetByName("Fornecedores")),
      ideias: _sheetToObjects(ss.getSheetByName("Ideias_Impressao")),
      produtos: _sheetToObjects(ss.getSheetByName("Produtos")),
      deleted_ids: _getBackupKv(ss, "deleted_ids") || {},
      extra_bundle: _getBackupKv(ss, "extra_bundle") || {}
    });
  }

  return _jsonResponse({
    ok: true,
    sheet_url: ss.getUrl(),
    ideias: _sheetToObjects(ss.getSheetByName("Ideias_Impressao")),
    produtos: _sheetToObjects(ss.getSheetByName("Produtos")),
    vendas: _sheetToObjects(ss.getSheetByName("Vendas")),
    customers: _sheetToObjects(ss.getSheetByName("Clientes")),
    quotes: _sheetToObjects(ss.getSheetByName("Cotacoes_3D")),
    sales: _sheetToObjects(ss.getSheetByName("Pedidos_Vendas")),
    jobs: _sheetToObjects(ss.getSheetByName("Fila_3D")),
    suppliers: _sheetToObjects(ss.getSheetByName("Fornecedores"))
  });
}

function doPost(e) {
  const ss = _getOrCreateSpreadsheet();
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return _jsonResponse({ ok: false, error: "JSON inválido: " + err });
  }

  const action = body.action || "";

  if (action === "verify_pin") {
    return _jsonResponse(_checkPin(body.pin));
  }

  if (action === "save_printer_cloud_config") {
    const pinCheck = _checkPin(body.pin);
    if (!pinCheck.ok) return _jsonResponse(pinCheck);
    const props = PropertiesService.getScriptProperties();
    if (body.bambu_token !== undefined && String(body.bambu_token).trim() !== "") {
      props.setProperty(PROP_BAMBU_TOKEN, String(body.bambu_token).trim());
    } else if (body.clear_bambu) {
      props.deleteProperty(PROP_BAMBU_TOKEN);
    }
    if (body.anycubic_token !== undefined && String(body.anycubic_token).trim() !== "") {
      props.setProperty(PROP_ANYCUBIC_TOKEN, String(body.anycubic_token).trim());
    } else if (body.clear_anycubic) {
      props.deleteProperty(PROP_ANYCUBIC_TOKEN);
    }
    if (body.bridge_url !== undefined) {
      const cleanBridge = String(body.bridge_url || "").trim();
      if (cleanBridge) props.setProperty(PROP_PRINTER_BRIDGE_URL, cleanBridge);
      else props.deleteProperty(PROP_PRINTER_BRIDGE_URL);
    }
    return _jsonResponse({
      ok: true,
      bambu_configured: Boolean(props.getProperty(PROP_BAMBU_TOKEN)),
      anycubic_configured: Boolean(props.getProperty(PROP_ANYCUBIC_TOKEN)),
      bridge_url: String(props.getProperty(PROP_PRINTER_BRIDGE_URL) || "")
    });
  }

  if (action === "update_printer_telemetry") {
    const pinCheck = _checkPin(body.pin);
    if (!pinCheck.ok) return _jsonResponse(pinCheck);
    const incoming = Array.isArray(body.printers) ? body.printers : [];
    const saved = _getBackupKv(ss, "printer_telemetry") || { printers: [] };
    const merged = _mergePrinterTelemetryLists(saved.printers || [], incoming);
    const payload = {
      printers: merged,
      updated_at: new Date().toISOString(),
      source: String(body.source || "cloud_bridge")
    };
    _setBackupKv(ss, "printer_telemetry", payload);
    return _jsonResponse({ ok: true, count: merged.length, updated_at: payload.updated_at });
  }

  if (action === "analyze_photo") {
    const pinCheck = _checkPin(body.pin);
    if (!pinCheck.ok) return _jsonResponse(pinCheck);
    const images = _normalizeImageInputs(body);
    if (!images.length) return _jsonResponse({ ok: false, error: "Nenhuma imagem enviada para análise." });
    try {
      const extracted = _analyzeWithGemini(images, body.mime_type || "image/jpeg", body.categories);
      const prodSh = ss.getSheetByName("Produtos");
      const skuSugerido = _gerarProximoSkuServer(prodSh, extracted.nome || "Produto");
      return _jsonResponse({
        ok: true,
        extracted: extracted,
        sku_sugerido: skuSugerido
      });
    } catch (err) {
      return _jsonResponse({ ok: false, error: String(err.message || err) });
    }
  }

  if (action === "quick_add_supplier") {
    const pinCheck = _checkPin(body.pin);
    if (!pinCheck.ok) return _jsonResponse(pinCheck);
    const name = String(body.name || "").trim();
    if (!name) return _jsonResponse({ ok: false, error: "Informe o nome do fornecedor." });
    const sh = ss.getSheetByName("Fornecedores");
    const existentes = _sheetToObjects(sh);
    const dup = existentes.find(function(s) {
      return String(s.name || "").trim().toLowerCase() === name.toLowerCase();
    });
    if (dup) {
      return _jsonResponse({ ok: true, supplier: dup, reused: true });
    }
    const nextId = _nextNumericId(sh);
    const sup = {
      id: nextId,
      name: name,
      type: String(body.type || "Atacado / Loja"),
      contact: String(body.contact || ""),
      whatsapp: String(body.whatsapp || ""),
      site: String(body.site || ""),
      city_uf: String(body.city_uf || ""),
      lead_days: Number(body.lead_days || 5),
      min_order_brl: Number(body.min_order_brl || 0),
      notes: String(body.notes || "")
    };
    sh.appendRow([
      sup.id, sup.name, sup.type, sup.contact, sup.whatsapp,
      sup.site, sup.city_uf, sup.lead_days, sup.min_order_brl, sup.notes
    ]);
    return _jsonResponse({ ok: true, supplier: sup });
  }

  if (action === "quick_add_produto") {
    const pinCheck = _checkPin(body.pin);
    if (!pinCheck.ok) return _jsonResponse(pinCheck);

    const nome = String(body.nome || "").trim();
    if (!nome) return _jsonResponse({ ok: false, error: "Nome do produto é obrigatório." });

    const sh = ss.getSheetByName("Produtos");
    const existingSkus = _listExistingSkus(sh);
    let sku = String(body.sku || "").trim().toUpperCase();
    if (!sku) {
      sku = _gerarProximoSkuServer(sh, nome);
    } else if (existingSkus.indexOf(sku) !== -1) {
      if (body.auto_increment_on_conflict) {
        sku = _gerarProximoSkuServer(sh, nome);
      } else {
        return _jsonResponse({ ok: false, error: "O SKU '" + sku + "' já existe na planilha." });
      }
    }

    const images = _normalizeImageInputs(body);
    const fotoUrls = [];
    if (Array.isArray(body.foto_urls)) {
      for (let i = 0; i < body.foto_urls.length; i++) {
        const u = String(body.foto_urls[i] || "").trim();
        if (u) fotoUrls.push(u);
      }
    } else if (body.foto_url && !images.length) {
      fotoUrls.push(String(body.foto_url).trim());
    }

    if (images.length) {
      try {
        for (let i = 0; i < images.length; i++) {
          const idxLabel = ("0" + (i + 1)).slice(-2);
          const up = _savePhotoToDrive(images[i].base64, images[i].mime_type || "image/jpeg", sku + "_" + idxLabel + "_" + nome);
          fotoUrls.push(up.viewUrl);
        }
      } catch (err) {
        return _jsonResponse({ ok: false, error: "Falha ao salvar fotos no Google Drive: " + err });
      }
    }

    const fotoUrl = fotoUrls[0] || "";
    const fotosJson = JSON.stringify(fotoUrls);
    const nextId = _nextNumericId(sh);
    const agora = new Date().toISOString();
    const produto = {
      id: nextId,
      sku: sku,
      nome: nome,
      nicho: String(body.categoria || "Presentes Personalizados & Kits"),
      custo_brl: Number(body.custo_brl || 0),
      preco_brl: Number(body.preco_brl || 0),
      estoque: Number(body.estoque != null ? body.estoque : 1),
      estoque_min: Number(body.estoque_min != null ? body.estoque_min : 1),
      atualizado_em: agora,
      descricao: String(body.descricao || ""),
      subcategoria: String(body.subcategoria || ""),
      fornecedor_id: body.fornecedor_id || "",
      fornecedor_nome: String(body.fornecedor_nome || ""),
      foto_url: fotoUrl,
      item_type: String(body.item_type || "revenda"),
      dimensoes_cm: String(body.dimensoes_cm || ""),
      fotos_json: fotosJson
    };

    sh.appendRow([
      produto.id,
      produto.sku,
      produto.nome,
      produto.nicho,
      produto.custo_brl,
      produto.preco_brl,
      produto.estoque,
      produto.estoque_min,
      produto.atualizado_em,
      produto.descricao,
      produto.subcategoria,
      produto.fornecedor_id,
      produto.fornecedor_nome,
      produto.foto_url,
      produto.item_type,
      produto.dimensoes_cm,
      produto.fotos_json
    ]);

    return _jsonResponse({ ok: true, produto: produto, image_url: fotoUrl, image_urls: fotoUrls });
  }

  if (action === "add_ideia") {
    const termo = String(body.termo_ideia || "").trim();
    if (!termo) return _jsonResponse({ ok: false, error: "Informe termo_ideia" });
    const sh = ss.getSheetByName("Ideias_Impressao");
    const nextId = Math.max(1, sh.getLastRow());
    const agora = new Date().toISOString();
    sh.appendRow([
      nextId, termo, String(body.observacoes || ""), "pendente",
      0, 0, 0, 0, "", "", 0, 0, "", "[]", "", agora, ""
    ]);
    return _jsonResponse({ ok: true, id: nextId, termo_ideia: termo });
  }

  if (action === "sync_ideias") {
    const lista = Array.isArray(body.ideias) ? body.ideias : [];
    const cnt = _replaceSheetRows(ss, "Ideias_Impressao", lista, function(it) {
      return [
        it.id || "",
        it.termo_ideia || "",
        it.observacoes || "",
        it.status || "pendente",
        Number(it.preco_min_centavos || 0) / 100,
        Number(it.preco_medio_centavos || 0) / 100,
        Number(it.preco_max_centavos || 0) / 100,
        Number(it.preco_sugerido_centavos || 0) / 100,
        it.dimensao_mercado_mm || "",
        it.dimensao_fatiada_mm || "",
        Number(it.gramas_estimadas || 0),
        Number(it.tempo_estimado_min || 0),
        it.modelo_url || "",
        JSON.stringify(it.links || []),
        it.resumo_analise || "",
        it.criado_em || "",
        it.processado_em || ""
      ];
    });
    return _jsonResponse({ ok: true, sincronizadas: cnt });
  }

  if (action === "sync_erp_bundle") {
    const resumo = {};
    const replaceExplicit = body.merge_mode === "replace";
    const delIds = body.deleted_ids && typeof body.deleted_ids === "object" ? body.deleted_ids : {};
    const savedDel = _getBackupKv(ss, "deleted_ids") || {};
    const mergedDel = {};
    ["customers", "quotes", "sales", "jobs", "suppliers", "catalog", "printers", "spools", "purchases", "kits", "rubrics", "slicing_profiles", "models"].forEach(function(col) {
      const seen = {};
      const out = [];
      (Array.isArray(savedDel[col]) ? savedDel[col] : []).concat(Array.isArray(delIds[col]) ? delIds[col] : []).forEach(function(e) {
        const id = e && typeof e === "object" ? String(e.id || "") : String(e || "");
        if (!id) return;
        const idx = seen[id];
        const obj = typeof e === "object" ? e : { id: Number(id), deleted_at: new Date().toISOString() };
        if (idx === undefined) {
          seen[id] = out.length;
          out.push(obj);
        } else {
          out[idx] = obj;
        }
      });
      mergedDel[col] = out.slice(-500);
    });
    _setBackupKv(ss, "deleted_ids", mergedDel);

    if (body.extra_bundle && typeof body.extra_bundle === "object") {
      const prevExtra = _getBackupKv(ss, "extra_bundle") || {};
      const nextExtra = {};
      ["printers", "spools", "purchases", "kits", "rubrics", "slicing_profiles"].forEach(function(col) {
        const inc = Array.isArray(body.extra_bundle[col]) ? body.extra_bundle[col] : [];
        const cur = Array.isArray(prevExtra[col]) ? prevExtra[col] : [];
        if (replaceExplicit) {
          nextExtra[col] = inc;
        } else {
          const map = {};
          const keys = [];
          cur.concat(inc).forEach(function(it) {
            if (!it || typeof it !== "object") return;
            const k = String(it.id || it.name || "");
            if (!k) return;
            if (!Object.prototype.hasOwnProperty.call(map, k)) keys.push(k);
            map[k] = it;
          });
          nextExtra[col] = keys.map(function(k) { return map[k]; });
        }
      });
      _setBackupKv(ss, "extra_bundle", nextExtra);
    }

    const writeRows = function(sheetName, list, delCol, keyFn, rowMapper, timeFn) {
      if (replaceExplicit) {
        return _replaceSheetRows(ss, sheetName, list, rowMapper);
      }
      return _mergeSheetRows(ss, sheetName, list, mergedDel[delCol] || [], keyFn, rowMapper, timeFn).count;
    };

    if (Array.isArray(body.customers)) {
      resumo.customers = writeRows(
        "Clientes", body.customers, "customers",
        function(c) { return c.id ? "id:" + c.id : "n:" + String(c.name || "").toLowerCase(); },
        function(c) { return [c.id || "", c.name || "", c.whatsapp || "", c.email || "", c.city || "", c.birthday || "", c.notes || "", c.created_at || "", c.updated_at || ""]; },
        function(c) { return c.updated_at || c.created_at || ""; }
      );
    }
    if (Array.isArray(body.quotes)) {
      resumo.quotes = writeRows(
        "Cotacoes_3D", body.quotes, "quotes",
        function(q) { return q.id ? "id:" + q.id : "c:" + String(q.code || ""); },
        function(q) { return [q.id || "", q.code || "", q.customer_name || "", q.customer_whatsapp || "", q.title || "", Number(q.quantity || 1), Number(q.grams || 0), Number(q.time_min || 0), Number(q.unit_cost_brl || 0), Number(q.unit_price_brl || 0), Number(q.total_price_brl || 0), Number(q.estimated_profit_brl || 0), Number(q.lead_days || 1), q.status || "", q.notes || "", q.created_at || ""]; },
        function(q) { return q.created_at || ""; }
      );
    }
    if (Array.isArray(body.sales)) {
      resumo.sales = writeRows(
        "Pedidos_Vendas", body.sales, "sales",
        function(s) { return s.id ? "id:" + s.id : "t:" + String(s.created_at || "") + ":" + String(s.item_name || ""); },
        function(s) { return [s.id || "", s.item_name || "", s.customer_name || "", s.customer_whatsapp || "", s.channel || "", Number(s.quantity || 1), Number(s.unit_price_brl || 0), Number(s.discount_brl || 0), Number(s.freight_brl || 0), Number(s.total_price_brl || 0), s.payment_status || "", s.fulfillment_status || "", s.notes || "", s.created_at || ""]; },
        function(s) { return s.updated_at || s.created_at || ""; }
      );
    }
    if (Array.isArray(body.jobs)) {
      resumo.jobs = writeRows(
        "Fila_3D", body.jobs, "jobs",
        function(j) { return j.id ? "id:" + j.id : "t:" + String(j.title || ""); },
        function(j) {
          return [
            j.id || "", j.title || "", j.status || "", j.priority || "", j.target_type || "", j.customer_name || "",
            j.printer_name || "", j.spool_label || "", j.rubric_name || "", Number(j.quantity || 0),
            Number(j.estimated_grams || 0), Number(j.estimated_time_min || 0), j.slicing_notes || "", j.notes || "",
            j.updated_at || "", JSON.stringify(j)
          ];
        },
        function(j) { return j.updated_at || j.created_at || ""; }
      );
    }
    if (Array.isArray(body.suppliers)) {
      resumo.suppliers = writeRows(
        "Fornecedores", body.suppliers, "suppliers",
        function(f) { return f.id ? "id:" + f.id : "n:" + String(f.name || "").toLowerCase(); },
        function(f) { return [f.id || "", f.name || "", f.type || "", f.contact || "", f.whatsapp || "", f.site || "", f.city_uf || "", Number(f.lead_days || 0), Number(f.min_order_brl || 0), f.notes || ""]; },
        function() { return ""; }
      );
    }
    if (Array.isArray(body.catalog)) {
      resumo.catalog = writeRows(
        "Produtos", body.catalog, "catalog",
        function(p) {
          const sku = String(p.code || p.sku || "").trim().toUpperCase();
          return sku ? "sku:" + sku : "id:" + (p.id || "");
        },
        function(p) {
          return [
            p.id || "",
            p.code || p.sku || "",
            p.name || p.nome || "",
            p.category || p.nicho || "",
            Number(p.unit_cost_brl ?? p.custo_brl ?? 0),
            Number(p.sale_price_brl ?? p.preco_brl ?? 0),
            Number(p.stock_qty ?? p.estoque ?? 0),
            Number(p.min_stock_alert ?? p.estoque_min ?? 1),
            p.updated_at || p.atualizado_em || "",
            p.description || p.notes || p.descricao || "",
            p.subcategory || p.subcategoria || "",
            p.supplier_id || p.fornecedor_id || "",
            p.supplier_name || p.fornecedor_nome || "",
            p.image_url || p.foto_url || "",
            p.item_type || "3d",
            p.dimensions_cm || p.dimensoes_cm || "",
            JSON.stringify(Array.isArray(p.image_urls) && p.image_urls.length ? p.image_urls : (p.image_url ? [p.image_url] : []))
          ];
        },
        function(p) { return p.updated_at || p.atualizado_em || ""; }
      );
    }
    return _jsonResponse({
      ok: true,
      sheet_url: ss.getUrl(),
      synced: resumo,
      merged_bundle: {
        customers: _sheetToObjects(ss.getSheetByName("Clientes")),
        quotes: _sheetToObjects(ss.getSheetByName("Cotacoes_3D")),
        sales: _sheetToObjects(ss.getSheetByName("Pedidos_Vendas")),
        jobs: _sheetToObjects(ss.getSheetByName("Fila_3D")),
        suppliers: _sheetToObjects(ss.getSheetByName("Fornecedores")),
        produtos: _sheetToObjects(ss.getSheetByName("Produtos")),
        deleted_ids: _getBackupKv(ss, "deleted_ids") || {},
        extra_bundle: _getBackupKv(ss, "extra_bundle") || {}
      }
    });
  }

  if (action === "add_produto") {
    const sh = ss.getSheetByName("Produtos");
    const nextId = _nextNumericId(sh);
    const urls = Array.isArray(body.foto_urls) && body.foto_urls.length
      ? body.foto_urls
      : (body.foto_url ? [String(body.foto_url)] : []);
    sh.appendRow([
      nextId,
      String(body.sku || _gerarProximoSkuServer(sh, body.nome || "Produto")),
      String(body.nome || ""),
      String(body.nicho || "Geral"),
      Number(body.custo_brl || 0),
      Number(body.preco_brl || 0),
      Number(body.estoque || 0),
      Number(body.estoque_min || 2),
      new Date().toISOString(),
      String(body.descricao || ""),
      String(body.subcategoria || ""),
      body.fornecedor_id || "",
      String(body.fornecedor_nome || ""),
      String(urls[0] || ""),
      String(body.item_type || "revenda"),
      String(body.dimensoes_cm || ""),
      JSON.stringify(urls)
    ]);
    return _jsonResponse({ ok: true, id: nextId });
  }

  if (action === "add_venda") {
    const sh = ss.getSheetByName("Vendas");
    const nextId = _nextNumericId(sh);
    sh.appendRow([
      nextId,
      new Date().toISOString(),
      String(body.cliente || "Consumidor Final"),
      String(body.canal || "loja"),
      String(body.pagamento || "pix"),
      Number(body.total_brl || 0),
      String(body.itens_resumo || "")
    ]);
    return _jsonResponse({ ok: true, id: nextId });
  }

  return _jsonResponse({ ok: false, error: "Ação não suportada: " + action });
}

// ============================================================================
// TELEMETRIA EM NUVEM — BAMBU LAB A1 & ANYCUBIC KOBRA S1 (SEM PC 24H)
// ============================================================================

function _normalizePrinterStatusLabel(rawStatus, online) {
  const s = String(rawStatus || "").toUpperCase().trim();
  if (!online && !s) return "Offline";
  if (s === "RUNNING" || s === "PRINTING" || s === "BUSY" || s === "1" || s === "PRINT") return "Imprimindo";
  if (s === "PAUSE" || s === "PAUSED" || s === "2") return "Pausada";
  if (s === "FINISH" || s === "FINISHED" || s === "COMPLETED") return "Concluída";
  if (s === "FAILED" || s === "ERROR" || s === "ABNORMAL") return "Falhou";
  if (s === "IDLE" || s === "FREE" || s === "STANDBY" || s === "READY" || s === "ONLINE" || online) return "Livre / Online";
  return "Offline";
}

function _fetchBambuCloudPrinters(token) {
  const result = { printers: [], warning: "" };
  if (!token) return result;
  const headers = {
    Authorization: "Bearer " + token,
    "User-Agent": "bambu_network_agent/01.09.05.01",
    Accept: "application/json"
  };

  let devices = [];
  try {
    const respBind = UrlFetchApp.fetch("https://api.bambulab.com/v1/iot-service/api/user/bind", {
      method: "get",
      headers: headers,
      muteHttpExceptions: true
    });
    const code = respBind.getResponseCode();
    if (code === 401 || code === 403) {
      result.warning = "Token Bambu Lab expirado ou inválido (HTTP " + code + ").";
      return result;
    }
    if (code >= 200 && code < 300) {
      const jsonBind = JSON.parse(respBind.getContentText() || "{}");
      devices = Array.isArray(jsonBind.devices) ? jsonBind.devices : [];
    } else {
      result.warning = "Nuvem Bambu respondeu HTTP " + code + ".";
    }
  } catch (err) {
    result.warning = "Falha ao consultar Nuvem Bambu: " + err;
    return result;
  }

  let tasksByDev = {};
  try {
    const respTasks = UrlFetchApp.fetch("https://api.bambulab.com/v1/user-service/my/tasks?limit=15", {
      method: "get",
      headers: headers,
      muteHttpExceptions: true
    });
    if (respTasks.getResponseCode() >= 200 && respTasks.getResponseCode() < 300) {
      const jsonTasks = JSON.parse(respTasks.getContentText() || "{}");
      const hits = Array.isArray(jsonTasks.hits) ? jsonTasks.hits : [];
      hits.forEach(function(t) {
        const dId = String(t.deviceId || "");
        if (dId && !tasksByDev[dId]) {
          tasksByDev[dId] = t;
        }
      });
    }
  } catch (err) {
    // Segue apenas com os dispositivos se a lista de tarefas falhar
  }

  const nowMs = Date.now();
  devices.forEach(function(d) {
    const devId = String(d.dev_id || "");
    const online = Boolean(d.online);
    const rawState = String(d.print_status || "");
    const task = tasksByDev[devId] || null;
    const isRunning = rawState.toUpperCase() === "RUNNING" || (task && Number(task.status) === 1);
    let progress = null;
    let remainingMin = null;
    let jobTitle = "";

    if (task) {
      jobTitle = String(task.title || task.designTitle || task.modelId || "").trim();
      const totalSec = Number(task.costTime || 0);
      const startMs = task.startTime ? Date.parse(String(task.startTime)) : 0;
      if (isRunning && totalSec > 0 && startMs > 0 && nowMs >= startMs) {
        const elapsedSec = (nowMs - startMs) / 1000;
        progress = Math.max(1, Math.min(99, Math.round((elapsedSec / totalSec) * 100)));
        remainingMin = Math.max(0, Math.round((totalSec - elapsedSec) / 60));
      } else if (rawState.toUpperCase() === "FINISH") {
        progress = 100;
        remainingMin = 0;
      }
    }

    result.printers.push({
      id: "bambu:" + devId,
      brand: "Bambu Lab",
      name: String(d.name || d.dev_model_name || "Bambu Lab A1"),
      model: String(d.dev_product_name || d.dev_model_name || "Bambu Lab"),
      online: online,
      status: _normalizePrinterStatusLabel(isRunning ? "RUNNING" : rawState, online),
      progress_pct: progress,
      remaining_min: remainingMin,
      current_layer: null,
      total_layers: null,
      nozzle_temp: null,
      bed_temp: null,
      job_name: jobTitle,
      source: "bambu_cloud_rest",
      updated_at: new Date().toISOString()
    });
  });

  return result;
}

function _md5Hex(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(text), Utilities.Charset.UTF_8);
  return bytes.map(function(b) {
    const v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function _buildAnycubicHeaders(token) {
  const appId = "f9b3528877c94d5c9c5af32245db46ef";
  const appSecret = "0cf75926606049a3937f56b0373b99fb";
  const appVersion = "1.0.0";
  const nonce = Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  const ts = String(Date.now());
  const sigInput = appId + ts + appVersion + appSecret + nonce + appId;
  return {
    "Xx-Device-Type": "web",
    "Xx-Is-Cn": "1",
    "Xx-Nonce": nonce,
    "Xx-Signature": _md5Hex(sigInput),
    "Xx-Timestamp": ts,
    "Xx-Version": appVersion,
    "XX-Token": token,
    "XX-LANGUAGE": "US",
    Accept: "application/json",
    "Content-Type": "application/json"
  };
}

function _fetchAnycubicCloudPrinters(token) {
  const result = { printers: [], warning: "" };
  if (!token) return result;
  const headers = _buildAnycubicHeaders(token);

  const endpoints = [
    { url: "https://cloud-universe.anycubic.com/p/p/workbench/api/work/printer/getPrinters", method: "get" },
    { url: "https://cloud-universe.anycubic.com/p/p/workbench/api/work/printer/printersStatus", method: "get" },
    { url: "https://cloud-universe.anycubic.com/p/p/workbench/api/work/printer/getPrinters", method: "post", payload: "{}" }
  ];

  let rawList = [];
  let lastCode = 0;
  let lastSnippet = "";
  for (let i = 0; i < endpoints.length; i++) {
    try {
      const ep = endpoints[i];
      const opts = {
        method: ep.method,
        headers: headers,
        muteHttpExceptions: true
      };
      if (ep.payload) opts.payload = ep.payload;
      const resp = UrlFetchApp.fetch(ep.url, opts);
      lastCode = resp.getResponseCode();
      const bodyTxt = resp.getContentText() || "{}";
      lastSnippet = bodyTxt.slice(0, 180);
      if (lastCode >= 200 && lastCode < 300) {
        const json = JSON.parse(bodyTxt);
        const data = json.data;
        if (Array.isArray(data) && data.length) {
          rawList = data;
          break;
        }
        if (data && typeof data === "object") {
          const cand = data.rows || data.list || data.printers || data.records || [];
          if (Array.isArray(cand) && cand.length) {
            rawList = cand;
            break;
          }
        }
        if (json.msg && String(json.code || "") !== "0" && String(json.code || "") !== "1") {
          lastSnippet = "code=" + json.code + " msg=" + json.msg;
        }
      }
    } catch (err) {
      result.warning = "Falha ao consultar Nuvem Anycubic: " + err;
    }
  }

  if (!rawList.length) {
    if (lastCode === 401 || lastCode === 403) {
      result.warning = "Token Anycubic (XX-Token) expirado ou inválido (HTTP " + lastCode + ").";
    } else if (!result.warning) {
      result.warning = "Anycubic Cloud não retornou impressoras (HTTP " + lastCode + ": " + lastSnippet + ").";
    }
    return result;
  }

  rawList.forEach(function(p) {
    const devId = String(p.id || p.printerId || p.device_id || p.key || p.name || "kobra");
    const online = Number(p.device_status || p.status || p.online || 0) === 1 || String(p.status || "").toLowerCase() === "online" || Boolean(p.online) || Boolean(p.is_printing);
    const isPrinting = Number(p.is_printing || 0) === 1 || String(p.print_status || p.state || "").toLowerCase() === "printing";
    const task = p.task || p.current_task || p.print_info || {};
    const progRaw = p.progress !== undefined ? p.progress : (task.progress !== undefined ? task.progress : null);
    const remRaw = p.remain_time !== undefined ? p.remain_time : (task.remain_time !== undefined ? task.remain_time : null);
    const currLayer = p.curr_layer !== undefined ? p.curr_layer : (task.curr_layer !== undefined ? task.curr_layer : null);
    const totalLayers = p.total_layers !== undefined ? p.total_layers : (task.total_layers !== undefined ? task.total_layers : null);
    const noz = p.curr_hotend_temp !== undefined ? p.curr_hotend_temp : (p.nozzle_temp !== undefined ? p.nozzle_temp : null);
    const bed = p.curr_hotbed_temp !== undefined ? p.curr_hotbed_temp : (p.bed_temp !== undefined ? p.bed_temp : null);
    const jobName = String(p.gcode_name || p.filename || task.gcode_name || task.filename || "").trim();

    result.printers.push({
      id: "anycubic:" + devId,
      brand: "Anycubic",
      name: String(p.name || p.printerName || p.machine_name || "Anycubic Kobra S1"),
      model: String(p.deviceModel || p.machine_type || p.model || "Kobra S1"),
      online: online,
      status: _normalizePrinterStatusLabel(isPrinting ? "PRINTING" : (p.print_status || p.state || (online ? "ONLINE" : "OFFLINE")), online),
      progress_pct: progRaw !== null && progRaw !== "" ? Math.round(Number(progRaw)) : null,
      remaining_min: remRaw !== null && remRaw !== "" ? Math.round(Number(remRaw)) : null,
      current_layer: currLayer !== null && currLayer !== "" ? Number(currLayer) : null,
      total_layers: totalLayers !== null && totalLayers !== "" ? Number(totalLayers) : null,
      nozzle_temp: noz !== null && noz !== "" ? Number(noz) : null,
      bed_temp: bed !== null && bed !== "" ? Number(bed) : null,
      job_name: jobName,
      source: "anycubic_cloud_rest",
      updated_at: new Date().toISOString()
    });
  });

  return result;
}

function _mergePrinterTelemetryLists(cachedList, freshList) {
  const byId = {};
  const order = [];
  const nowMs = Date.now();

  (Array.isArray(cachedList) ? cachedList : []).forEach(function(item) {
    if (!item || !item.id) return;
    byId[String(item.id)] = item;
    order.push(String(item.id));
  });

  (Array.isArray(freshList) ? freshList : []).forEach(function(item) {
    if (!item || !item.id) return;
    const key = String(item.id);
    const prev = byId[key];
    if (!prev) {
      byId[key] = item;
      order.push(key);
      return;
    }
    const prevIsMqtt = String(prev.source || "").indexOf("mqtt") >= 0;
    const prevAgeSec = prev.updated_at ? (nowMs - _parseTimeMs(prev.updated_at)) / 1000 : 999999;
    if (prevIsMqtt && String(item.source || "").indexOf("rest") >= 0 && prevAgeSec < 300) {
      byId[key] = Object.assign({}, item, prev, { online: item.online || prev.online });
    } else {
      byId[key] = Object.assign({}, prev, item);
    }
  });

  return order.map(function(k) { return byId[k]; });
}

function _getLivePrinterTelemetry(ss, forceRefresh) {
  const props = PropertiesService.getScriptProperties();
  const bambuToken = String(props.getProperty(PROP_BAMBU_TOKEN) || "").trim();
  const anycubicToken = String(props.getProperty(PROP_ANYCUBIC_TOKEN) || "").trim();
  const bridgeUrl = String(props.getProperty(PROP_PRINTER_BRIDGE_URL) || "").trim();

  const cached = _getBackupKv(ss, "printer_telemetry") || { printers: [], updated_at: "" };
  let printers = Array.isArray(cached.printers) ? cached.printers : [];
  const warnings = [];

  if (forceRefresh) {
    const fresh = [];
    if (bambuToken) {
      const bRes = _fetchBambuCloudPrinters(bambuToken);
      if (bRes.warning) warnings.push(bRes.warning);
      fresh.push.apply(fresh, bRes.printers);
    }
    if (anycubicToken) {
      const aRes = _fetchAnycubicCloudPrinters(anycubicToken);
      if (aRes.warning) warnings.push(aRes.warning);
      fresh.push.apply(fresh, aRes.printers);
    }
    if (bridgeUrl) {
      try {
        const resp = UrlFetchApp.fetch(bridgeUrl, { method: "get", muteHttpExceptions: true });
        if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
          const bData = JSON.parse(resp.getContentText() || "{}");
          if (Array.isArray(bData.printers)) {
            fresh.push.apply(fresh, bData.printers);
          }
        }
      } catch (err) {
        warnings.push("Ponte MQTT offline: " + err);
      }
    }
    if (fresh.length) {
      printers = _mergePrinterTelemetryLists(printers, fresh);
      _setBackupKv(ss, "printer_telemetry", {
        printers: printers,
        updated_at: new Date().toISOString(),
        source: "cloud_hybrid"
      });
    }
  }

  return {
    ok: true,
    printers: printers,
    bambu_configured: Boolean(bambuToken),
    anycubic_configured: Boolean(anycubicToken),
    bridge_url: bridgeUrl,
    warnings: warnings,
    updated_at: new Date().toISOString()
  };
}
