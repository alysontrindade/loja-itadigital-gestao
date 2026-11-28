/**
 * Regras compartilhadas da loja Ita Arte 3D:
 * - Geração determinística de SKU (2 letras iniciais + 2 números sequenciais)
 * - Lista oficial unificada de categorias da loja física + 3D
 * - Fornecedores reais pré-cadastrados
 * - Cálculo de lucro e margem sobre venda / markup
 */

export const LOJA_CATEGORIES = [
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
  "Brindes & Comércio Local",
];

export const DEFAULT_SUPPLIERS = [
  { id: 1, name: "Atacajunto BH", type: "Atacado / Eletrônicos BH", contact: "Pedido online / Balcão BH", whatsapp: "", site: "https://atacajunto.com", city_uf: "Belo Horizonte - MG", lead_days: 3, min_order_brl: 200, notes: "Sem DIFAL interestadual (MG). Forte em películas, capas, cabos e fones." },
  { id: 2, name: "Mercado Livre", type: "Marketplace / FULL", contact: "Compra c/ Cupom FULL", whatsapp: "", site: "https://www.mercadolivre.com.br", city_uf: "Nacional (FULL)", lead_days: 3, min_order_brl: 79, notes: "Forte em térmicos 1200ml, astronauta, espelhos LED e filamentos." },
  { id: 3, name: "Fabricação Própria 3D", type: "Produção Interna (Bambu Lab A1)", contact: "Atelier Ita Arte 3D", whatsapp: "", site: "", city_uf: "Itamarandiba - MG", lead_days: 1, min_order_brl: 0, notes: "Peças impressas em 3D na loja." },
  { id: 4, name: "Voolt3D Filamentos", type: "Filamentos & Insumos 3D", contact: "Atendimento Voolt3D", whatsapp: "31999990001", site: "https://voolt3d.com.br", city_uf: "São Paulo - SP", lead_days: 5, min_order_brl: 250, notes: "PLA / PETG nacional." },
  { id: 5, name: "3D Lab Brasil", type: "Filamentos & Resinas", contact: "Comercial 3D Lab", whatsapp: "31999990002", site: "https://3dlab.com.br", city_uf: "Belo Horizonte - MG", lead_days: 3, min_order_brl: 200, notes: "Entrega rápida em MG." },
  { id: 6, name: "Papelândia", type: "Atacado Papelaria", contact: "Vendas Papelândia", whatsapp: "", site: "", city_uf: "Belo Horizonte - MG", lead_days: 4, min_order_brl: 300, notes: "Papelaria fofa, cadernos de disco e estojos." },
  { id: 7, name: "Marlon Distribuidora", type: "Atacado Eletrônicos / Variedades", contact: "Marlon Atacado", whatsapp: "", site: "", city_uf: "São Paulo - SP", lead_days: 6, min_order_brl: 300, notes: "Cabos USB-C, fones M10 e mini processadores." },
  { id: 8, name: "Look China", type: "Atacado Variedades", contact: "Look China Atacado", whatsapp: "", site: "", city_uf: "São Paulo - SP", lead_days: 6, min_order_brl: 300, notes: "Ring light, ventiladores, estiletes e fitas." },
  { id: 9, name: "Feira da Madrugada", type: "Atacado SP", contact: "Compras SP", whatsapp: "", site: "", city_uf: "São Paulo - SP", lead_days: 6, min_order_brl: 250, notes: "Copo térmico 500ml e variedades." },
];

const SKU_STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "e", "em", "na", "no", "nas", "nos",
  "com", "sem", "para", "pra", "por", "a", "o", "as", "os",
  "um", "uma", "uns", "umas", "c", "p", "n",
]);

function stripAccents(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Extrai exatamente 2 letras maiúsculas a partir das iniciais das palavras relevantes do produto.
 * - "Copo Térmico Inox 1200ml" -> "CT"
 * - "Caixa de Som Bluetooth" -> "CS"
 * - "Perfume" -> "PE"
 */
export function gerarIniciaisSku(nome) {
  const clean = stripAccents(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .trim();

  if (!clean) return "PR";

  const rawWords = clean.split(/\s+/).filter(Boolean);
  const relevant = [];

  for (const w of rawWords) {
    if (SKU_STOPWORDS.has(w.toLowerCase())) continue;
    const lettersOnly = w.replace(/[^A-Z]/g, "");
    // Ignora unidades puramente numéricas (ex.: "1200ML" tem ML, mas queremos evitar prefixos de medida se já houver palavras)
    if (!lettersOnly) continue;
    if (/^\d+[A-Z]{1,2}$/.test(w) && relevant.length >= 1) continue;
    relevant.push(lettersOnly);
  }

  if (relevant.length >= 2) {
    return `${relevant[0][0]}${relevant[1][0]}`;
  }
  if (relevant.length === 1) {
    const first = relevant[0];
    if (first.length >= 2) return first.slice(0, 2);
    return `${first[0]}X`;
  }
  return "PR";
}

/**
 * Calcula o próximo SKU sequencial para o prefixo (ex.: CT01, CT02... até CT99, depois CT100).
 */
export function gerarProximoSku(nome, existingSkus = []) {
  const prefix = gerarIniciaisSku(nome);
  const rx = new RegExp(`^${prefix}(\\d+)$`, "i");
  let maxNum = 0;

  for (const raw of existingSkus || []) {
    const sku = String(raw || "").trim().toUpperCase();
    const match = sku.match(rx);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  const nextNum = maxNum + 1;
  const suffix = nextNum < 100 ? String(nextNum).padStart(2, "0") : String(nextNum);
  return `${prefix}${suffix}`;
}

export function skuJaExiste(sku, existingSkus = []) {
  const norm = String(sku || "").trim().toUpperCase();
  if (!norm) return false;
  return (existingSkus || []).some((item) => String(item || "").trim().toUpperCase() === norm);
}

export function calcularLucroMargem(compraBrl, vendaBrl) {
  const compra = Math.max(0, Number(compraBrl || 0));
  const venda = Math.max(0, Number(vendaBrl || 0));
  const lucro = Math.round((venda - compra) * 100) / 100;
  const margem_pct = venda > 0 ? Math.round(((venda - compra) / venda) * 1000) / 10 : 0;
  const markup_pct = compra > 0 ? Math.round(((venda - compra) / compra) * 1000) / 10 : 0;
  return { lucro_brl: lucro, margem_pct, markup_pct };
}
