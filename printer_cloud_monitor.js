import { escapeHtml, formatDateTimePtBr, showToast } from "./utils.js?v=2.9.0";

const DEFAULT_API_URL =
  "https://script.google.com/macros/s/AKfycbwK6zoPDcH91TFfHZzBCQTsgnul7tTJsdAnVVu_bwCk6AHCxGWpEKm9ByNX5_lx7JN-dQ/exec";
const STORAGE_API_KEY = "loja_itadigital_sheets_api_url";
const STORAGE_PIN_KEY = "loja_itadigital_store_pin";
const STORAGE_BRIDGE_KEY = "itaarte3d_printer_bridge_url";

function getSheetsApiUrl() {
  const inputVal = typeof document !== "undefined" ? document.getElementById("apiUrlInput")?.value.trim() : "";
  if (inputVal) return inputVal;
  try {
    const saved = (localStorage.getItem(STORAGE_API_KEY) || "").trim();
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_API_URL;
}

function getStoredPin() {
  try {
    return (localStorage.getItem(STORAGE_PIN_KEY) || "").trim();
  } catch {
    return "";
  }
}

function formatRemainingMin(mins) {
  if (mins === null || mins === undefined || !Number.isFinite(Number(mins))) return "—";
  const m = Math.max(0, Math.round(Number(mins)));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${String(rem).padStart(2, "0")}m`;
}

function badgeClassForStatus(status) {
  const s = String(status || "").toLowerCase();
  if (s.includes("imprimindo")) return "live-pill-printing";
  if (s.includes("livre") || s.includes("online") || s.includes("conclu")) return "live-pill-online";
  if (s.includes("pausad")) return "live-pill-warn";
  return "live-pill-offline";
}

export function renderLivePrintersHtml(payload) {
  const data = payload || {};
  const printers = Array.isArray(data.printers) ? data.printers : [];
  const bambuOk = Boolean(data.bambu_configured);
  const anycubicOk = Boolean(data.anycubic_configured);
  const warnings = Array.isArray(data.warnings) ? data.warnings.filter(Boolean) : [];

  const statusStrip = `
    <div class="live-status-strip">
      <span class="live-conn-chip ${bambuOk ? "is-ok" : "is-pending"}">
        Bambu Lab Nuvem: <strong>${bambuOk ? "Configurada" : "Falta token"}</strong>
      </span>
      <span class="live-conn-chip ${anycubicOk ? "is-ok" : "is-pending"}">
        Anycubic Nuvem: <strong>${anycubicOk ? "Configurada" : "Falta token"}</strong>
      </span>
      ${data.bridge_url ? `<span class="live-conn-chip is-ok">Ponte MQTT: <strong>Ativa</strong></span>` : ""}
      ${data.updated_at ? `<span class="live-updated">Atualizado: ${escapeHtml(formatDateTimePtBr(data.updated_at))}</span>` : ""}
    </div>
  `;

  const warningsHtml = warnings.length
    ? `<div class="live-warn-box">${warnings.map((w) => `<div>⚠️ ${escapeHtml(w)}</div>`).join("")}</div>`
    : "";

  if (!printers.length) {
    const needsSetup = !bambuOk && !anycubicOk && !data.bridge_url;
    return `
      ${statusStrip}
      ${warningsHtml}
      <div class="live-printers-grid">
        <article class="live-printer-card is-placeholder">
          <div class="live-card-head">
            <div>
              <div class="live-brand">BAMBU LAB</div>
              <h3 class="live-name">Bambu Lab A1</h3>
            </div>
            <span class="live-pill live-pill-offline">${bambuOk ? "Sem retorno" : "Aguardando token"}</span>
          </div>
          <p class="live-empty-note">
            ${
              needsSetup
                ? "Conecte seu token da conta Bambu Lab em ⚙️ Configurar Nuvem para acompanhar aqui 24h sem PC ligado."
                : "Nenhuma impressora retornada ainda pela conta Bambu Lab. Clique em ↻ Atualizar."
            }
          </p>
          <button class="btn btn-secondary btn-sm" data-cloud-config type="button">⚙️ Configurar Bambu Nuvem</button>
        </article>
        <article class="live-printer-card is-placeholder">
          <div class="live-card-head">
            <div>
              <div class="live-brand">ANYCUBIC</div>
              <h3 class="live-name">Anycubic Kobra S1</h3>
            </div>
            <span class="live-pill live-pill-offline">${anycubicOk ? "Sem retorno" : "Aguardando token"}</span>
          </div>
          <p class="live-empty-note">
            ${
              needsSetup
                ? "Cole o XX-Token de cloud-universe.anycubic.com em ⚙️ Configurar Nuvem para ver progresso, tempo e temperaturas."
                : "Nenhuma impressora retornada ainda pela conta Anycubic. Clique em ↻ Atualizar."
            }
          </p>
          <button class="btn btn-secondary btn-sm" data-cloud-config type="button">⚙️ Configurar Anycubic Nuvem</button>
        </article>
      </div>
    `;
  }

  const cardsHtml = printers
    .map((p) => {
      const pct =
        p.progress_pct !== null && p.progress_pct !== undefined && Number.isFinite(Number(p.progress_pct))
          ? Math.max(0, Math.min(100, Math.round(Number(p.progress_pct))))
          : null;
      const layerText =
        p.current_layer !== null && p.current_layer !== undefined
          ? `${p.current_layer}${p.total_layers ? `/${p.total_layers}` : ""}`
          : "—";
      const nozzleText =
        p.nozzle_temp !== null && p.nozzle_temp !== undefined ? `${Math.round(Number(p.nozzle_temp))} °C` : "—";
      const bedText =
        p.bed_temp !== null && p.bed_temp !== undefined ? `${Math.round(Number(p.bed_temp))} °C` : "—";

      return `
        <article class="live-printer-card">
          <div class="live-card-head">
            <div>
              <div class="live-brand">${escapeHtml(p.brand || "Impressora 3D")} • ${escapeHtml(p.model || "")}</div>
              <h3 class="live-name">${escapeHtml(p.name || "Impressora")}</h3>
            </div>
            <span class="live-pill ${badgeClassForStatus(p.status)}">${escapeHtml(p.status || "Offline")}</span>
          </div>

          <div class="live-job-line">
            <span>Arquivo:</span>
            <strong title="${escapeHtml(p.job_name || "")}">${escapeHtml(p.job_name || "Nenhum trabalho ativo")}</strong>
          </div>

          <div class="live-progress-wrap">
            <div class="live-progress-head tnum">
              <span>Progresso</span>
              <strong>${pct !== null ? `${pct}%` : "—"}</strong>
            </div>
            <div class="live-progress-track">
              <div class="live-progress-fill" style="width:${pct !== null ? pct : 0}%"></div>
            </div>
          </div>

          <div class="live-meta-row tnum">
            <div><span>Restante</span><strong>${escapeHtml(formatRemainingMin(p.remaining_min))}</strong></div>
            <div><span>Camada</span><strong>${escapeHtml(layerText)}</strong></div>
            <div><span>Bico / Mesa</span><strong>${escapeHtml(nozzleText)} / ${escapeHtml(bedText)}</strong></div>
          </div>
        </article>
      `;
    })
    .join("");

  return `
    ${statusStrip}
    ${warningsHtml}
    <div class="live-printers-grid">${cardsHtml}</div>
  `;
}

function initCloudMonitor() {
  if (typeof document === "undefined") return;

  const containers = [
    document.getElementById("dash-live-printers"),
    document.getElementById("printers-live-cloud"),
  ].filter(Boolean);
  if (!containers.length) return;

  const backdrop = document.getElementById("printer-cloud-backdrop");
  const form = document.getElementById("printer-cloud-form");
  const pinInput = document.getElementById("pc-pin");
  const bambuInput = document.getElementById("pc-bambu-token");
  const anycubicInput = document.getElementById("pc-anycubic-token");
  const bridgeInput = document.getElementById("pc-bridge-url");
  const statusBanner = document.getElementById("pc-config-status");
  let lastPayload = null;
  let loading = false;

  function paint(payload) {
    lastPayload = payload;
    const html = renderLivePrintersHtml(payload);
    for (const el of containers) {
      el.innerHTML = html;
    }
    bindContainerTriggers();
  }

  function openConfigModal() {
    if (!backdrop) return;
    if (pinInput) pinInput.value = getStoredPin();
    if (bridgeInput) {
      try {
        bridgeInput.value = (lastPayload && lastPayload.bridge_url) || localStorage.getItem(STORAGE_BRIDGE_KEY) || "";
      } catch {
        bridgeInput.value = (lastPayload && lastPayload.bridge_url) || "";
      }
    }
    if (bambuInput) {
      bambuInput.value = "";
      bambuInput.placeholder = lastPayload?.bambu_configured
        ? "Já configurado na nuvem (cole só se quiser substituir)"
        : "Cole aqui o Access Token da Bambu Lab (JWT eyJ...)";
    }
    if (anycubicInput) {
      anycubicInput.value = "";
      anycubicInput.placeholder = lastPayload?.anycubic_configured
        ? "Já configurado na nuvem (cole só se quiser substituir)"
        : "Cole aqui o XX-Token de cloud-universe.anycubic.com";
    }
    if (statusBanner) {
      statusBanner.textContent = `Bambu Lab: ${lastPayload?.bambu_configured ? "Configurada" : "Pendente"} | Anycubic: ${lastPayload?.anycubic_configured ? "Configurada" : "Pendente"}`;
    }
    backdrop.hidden = false;
  }

  function bindContainerTriggers() {
    document.querySelectorAll("[data-cloud-config]").forEach((btn) => {
      if (btn.dataset.boundCloud) return;
      btn.dataset.boundCloud = "1";
      btn.addEventListener("click", openConfigModal);
    });
    document.querySelectorAll("[data-cloud-refresh]").forEach((btn) => {
      if (btn.dataset.boundCloud) return;
      btn.dataset.boundCloud = "1";
      btn.addEventListener("click", () => fetchTelemetry({ manual: true }));
    });
  }

  async function fetchTelemetry({ manual = false } = {}) {
    if (loading) return;
    loading = true;
    try {
      const apiUrl = getSheetsApiUrl();
      let directBridge = "";
      try {
        directBridge = (localStorage.getItem(STORAGE_BRIDGE_KEY) || "").trim();
      } catch {
        directBridge = "";
      }

      if (directBridge) {
        try {
          const rBridge = await fetch(directBridge.replace(/\/$/, "") + "/api/printers/live");
          const bData = await rBridge.json();
          if (bData && bData.ok && Array.isArray(bData.printers) && bData.printers.length) {
            paint({
              ok: true,
              printers: bData.printers,
              bambu_configured: true,
              anycubic_configured: true,
              bridge_url: directBridge,
              updated_at: bData.updated_at,
            });
            if (manual) showToast("Status das impressoras atualizado via Ponte Cloud!");
            return;
          }
        } catch {
          // Segue para Apps Script se a ponte direta falhar
        }
      }

      const sep = apiUrl.includes("?") ? "&" : "?";
      const res = await fetch(apiUrl + sep + "action=get_printer_telemetry&refresh=1");
      const data = await res.json();
      if (!data || !data.ok) {
        throw new Error((data && data.error) || "Apps Script ainda não atualizado com telemetria");
      }
      paint(data);
      if (manual) showToast("Andamento das impressoras atualizado da nuvem!");
    } catch (err) {
      paint({
        ok: false,
        printers: [],
        bambu_configured: false,
        anycubic_configured: false,
        warnings: [
          `Para ativar na nuvem, atualize o Apps Script (google_sheets_backend.gs) e configure os tokens: ${err.message}`,
        ],
      });
      if (manual) showToast("Não foi possível consultar a nuvem das impressoras: " + err.message);
    } finally {
      loading = false;
    }
  }

  document.getElementById("pc-close-btn")?.addEventListener("click", () => {
    if (backdrop) backdrop.hidden = true;
  });

  document.getElementById("pc-copy-anycubic-cmd")?.addEventListener("click", async () => {
    const cmd = 'copy(localStorage.getItem("XX-Token")); console.log("XX-Token:", localStorage.getItem("XX-Token"));';
    try {
      await navigator.clipboard.writeText(cmd);
      showToast("Comando copiado! Cole no Console (F12) em cloud-universe.anycubic.com");
    } catch {
      showToast("Copie manualmente: " + cmd);
    }
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pin = (pinInput?.value || "").trim();
    const bambuToken = (bambuInput?.value || "").trim();
    const anycubicToken = (anycubicInput?.value || "").trim();
    const bridgeUrl = (bridgeInput?.value || "").trim();

    try {
      if (pin) localStorage.setItem(STORAGE_PIN_KEY, pin);
      localStorage.setItem(STORAGE_BRIDGE_KEY, bridgeUrl);
    } catch {
      // ignore storage errors
    }

    try {
      const res = await fetch(getSheetsApiUrl(), {
        method: "POST",
        body: JSON.stringify({
          action: "save_printer_cloud_config",
          pin,
          bambu_token: bambuToken,
          anycubic_token: anycubicToken,
          bridge_url: bridgeUrl,
        }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Erro ao salvar configuração");
      if (backdrop) backdrop.hidden = true;
      showToast("Configuração das impressoras salva com segurança na nuvem!");
      await fetchTelemetry({ manual: false });
    } catch (err) {
      showToast("Falha ao salvar tokens na nuvem: " + err.message);
    }
  });

  bindContainerTriggers();
  fetchTelemetry({ manual: false });

  setInterval(() => {
    if (document.visibilityState === "visible") {
      fetchTelemetry({ manual: false });
    }
  }, 30000);
}

initCloudMonitor();
