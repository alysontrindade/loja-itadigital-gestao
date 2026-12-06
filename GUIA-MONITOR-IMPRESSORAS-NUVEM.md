# Monitor Ao Vivo de Impressoras 3D na Nuvem (Bambu Lab A1 + Anycubic Kobra S1)

Esta integração permite acompanhar as duas impressoras **em um único lugar dentro do sistema ItaDigital / Ita Arte 3D** (Dashboard e aba **Impressoras**), **100% pela nuvem e sem precisar de computador ligado 24h na loja**.

---

## Passo 1 — Atualizar o Apps Script da Planilha Google (1 minuto)

1. Abra o seu projeto no **Google Apps Script** (o mesmo da Planilha Google da loja).
2. Cole o código atualizado de:
   [cloud/google_sheets_backend.gs](file:///H:/Meu%20Drive/ANTIGRAVITY/loja-itamarandiba-gestao/cloud/google_sheets_backend.gs)
3. Salve (`Ctrl + S`) e publique mantendo a mesma URL:
   - **Implantar** > **Gerenciar implantações** > ícone de lápis (**Editar**) > **Nova versão** > **Implantar**.

---

## Passo 2 — Pegar os Tokens das Impressoras

### Anycubic Kobra S1 (`XX-Token`)
1. Entre em `https://cloud-universe.anycubic.com` no navegador e faça login na sua conta Anycubic.
2. Aperte **`F12`** (aba **Console**) e cole:
   ```js
   copy(localStorage.getItem("XX-Token")); console.log(localStorage.getItem("XX-Token"));
   ```
3. O código copiado é o seu **Token Anycubic (`XX-Token`)**.

### Bambu Lab A1 (`BAMBU_ACCESS_TOKEN`)
1. No navegador conectado em `https://bambulab.com` ou no app/Bambu Studio, copie o token de sessão `token` dos cookies de `bambulab.com` (ou gere via login no script Python / API Bambu).
2. No **Modo Direto** (só com o Apps Script, sem servidor extra), o sistema já mostra se a Bambu A1 está **Imprimindo / Livre / Offline**, o nome do arquivo e estimativa de `%` e minutos restantes pela nuvem Bambu.

---

## Passo 3 — Colar no Sistema da Loja (uma única vez)

1. Abra o Hub (`index.html` ou GitHub Pages) e clique em **⚙️ Configurar Nuvem** no painel **Monitor Ao Vivo — Impressoras 3D (Nuvem)**.
2. Preencha o **PIN da loja** e cole os tokens da **Bambu Lab** e/ou **Anycubic**.
3. Clique em **Salvar na Nuvem**: os tokens ficam guardados apenas no seu **Google Apps Script** (`ScriptProperties`), nunca no GitHub.

---

## Opcional — Precisão segundo a segundo (Camada e Temperatura da Bambu A1 via MQTT)

Se você quiser que a **Bambu Lab A1** também mostre **temperatura exata do bico/mesa, camada atual/total e `%` exato segundo a segundo** mesmo com o PC desligado:
- Você pode hospedar gratuitamente o arquivo [cloud/printer_cloud_bridge.py](file:///H:/Meu%20Drive/ANTIGRAVITY/loja-itamarandiba-gestao/cloud/printer_cloud_bridge.py) (usando [cloud/requirements-bridge.txt](file:///H:/Meu%20Drive/ANTIGRAVITY/loja-itamarandiba-gestao/cloud/requirements-bridge.txt)) em serviços como **Render**, **Railway** ou **Google Cloud Run**.
- Informe as variáveis de ambiente `BAMBU_ACCESS_TOKEN`, `ANYCUBIC_WEB_TOKEN`, `SHEETS_API_URL` e `STORE_PIN` (e opcionalmente cole a URL pública gerada em **URL da Ponte MQTT** no modal de configuração).
