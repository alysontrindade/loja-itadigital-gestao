# Guia Rápido de Ativação e Hospedagem (Cadastro por Foto + IA)

Seu sistema já usa **GitHub Pages (gratuito, HTTPS e pronto para câmera do celular)** combinado com o seu **Google Apps Script + Planilha Google + Google Drive (para salvar as fotos)** e **Gemini Flash (IA gratuita para ler as fotos)**.

Você não precisa criar nenhuma conta de servidor paga nem configurar banco complexo. Basta seguir os **3 passos abaixo (leva ~3 minutos)**:

---

## Passo 1 — Gerar sua Chave Gratuita da IA (Google Gemini)

1. Acesse o Google AI Studio: `https://aistudio.google.com/apikey`
2. Entre com sua conta Google (`alysontrindadef@gmail.com`).
3. Clique em **"Criar chave de API" (Create API key)** e copie o código gerado (ex.: `AIzaSy...`).

---

## Passo 2 — Atualizar o Backend no Google Apps Script

1. Abra o seu projeto do Google Apps Script que gera a URL `/exec` da Planilha.
2. Substitua todo o código pelo arquivo atualizado:
   [cloud/google_sheets_backend.gs](file:///H:/Meu%20Drive/ANTIGRAVITY/loja-itamarandiba-gestao/cloud/google_sheets_backend.gs)
3. No início do código, localize a função `ativarComMinhaConfiguracao()`:
   - Cole sua chave dentro de `SUA_CHAVE_GEMINI = "AIzaSy..."`
   - Defina o PIN rápido da loja dentro de `SEU_PIN_LOJA = "1234"` *(use 4 a 6 dígitos que você preferir)*
   - Salve (`Ctrl + S`).
4. No menu superior do Apps Script, selecione **`ativarComMinhaConfiguracao`** e clique em **Executar** (autorize as permissões de Planilha, Google Drive e Acesso Externo quando o Google pedir).
   - *Dica de segurança:* Depois de executar 1 vez, você pode apagar a chave escrita no código da função `ativarComMinhaConfiguracao()`, pois ela já ficou salva com segurança nas propriedades internas (`ScriptProperties`)!
5. Agora publique a nova versão **mantendo a mesma URL**:
   - Clique em **Implantar** > **Gerenciar implantações**
   - Clique no ícone de **lápis (Editar)** na implantação existente
   - Em *Versão*, selecione **Nova versão**
   - Clique em **Implantar**.

---

## Passo 3 — Enviar o Site Atualizado para o GitHub Pages

1. Dê um duplo clique no arquivo:
   [PUBLICAR-GITHUB.bat](file:///H:/Meu%20Drive/ANTIGRAVITY/loja-itamarandiba-gestao/PUBLICAR-GITHUB.bat)
   *(ou me peça para fazer o `git commit` e `git push` para você).*
2. Aguarde ~1 minuto para o GitHub Pages atualizar automaticamente.

---

## Como Usar no Celular da Loja (Igual Aplicativo)

1. No navegador do celular (Chrome no Android ou Safari no iPhone), abra:
   `https://alysontrindade.github.io/loja-itadigital-gestao/cadastro-rapido.html`
2. Digite o **PIN da loja** (só pede 1 vez por aparelho).
3. Para instalar como ícone na tela inicial do celular:
   - **Android (Chrome):** Toque nos 3 pontinhos (`⋮`) > **Adicionar à tela inicial / Instalar aplicativo**.
   - **iPhone (Safari):** Toque no botão **Compartilhar** (`↑`) > **Adicionar à Tela de Início**.

### Fluxo na Hora de Cadastrar
1. Toque em **📸 Tirar Foto** (ou escolha da Galeria).
2. A IA identifica o produto e preenche **Nome**, **Descrição**, **Categoria** e já calcula o **SKU automático** (2 letras das iniciais + 2 números em ordem, ex.: `Copo Térmico` -> `CT01`, próximo `CT02`).
3. Você preenche apenas **Preço de Compra**, **Preço de Venda** (pode usar os botões rápidos `+100%`, `+150%`, `+200%`), escolhe o **Fornecedor** (ou cria na hora em **+ Novo Fornecedor**) e ajusta a **Quantidade**.
4. Toque em **Salvar e Próxima Foto →**: a foto sobe automaticamente para a pasta `Fotos_Produtos_ItaArte3D` no seu Google Drive, a linha entra na aba `Produtos` da Planilha Google e o aparelho já fica limpo esperando a foto do próximo item (mantendo o mesmo fornecedor selecionado!).
