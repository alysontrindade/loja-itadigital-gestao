import assert from "node:assert/strict";
import {
  DEFAULT_SUPPLIERS,
  LOJA_CATEGORIES,
  calcularLucroMargem,
  gerarIniciaisSku,
  gerarProximoSku,
  skuJaExiste,
} from "../sku_utils.js";

// 1. Testes de iniciais (2 letras relevantes, ignorando preposições e acentos)
assert.equal(gerarIniciaisSku("Copo Térmico Inox 1200ml"), "CT");
assert.equal(gerarIniciaisSku("Caixa de Som Bluetooth"), "CS");
assert.equal(gerarIniciaisSku("Fone de Ouvido M90"), "FO");
assert.equal(gerarIniciaisSku("Perfume"), "PE");
assert.equal(gerarIniciaisSku("Óculos"), "OC");
assert.equal(gerarIniciaisSku("Caneta para Quadro"), "CQ");
assert.equal(gerarIniciaisSku("Z"), "ZX");
assert.equal(gerarIniciaisSku("A"), "PR");
assert.equal(gerarIniciaisSku(""), "PR");

// 2. Testes de sequência automática (2 letras + 2 números)
assert.equal(gerarProximoSku("Copo Térmico Inox", []), "CT01");
assert.equal(gerarProximoSku("Copo Térmico Inox", ["CT01", "CT02"]), "CT03");
assert.equal(gerarProximoSku("Copo Térmico Inox", ["ct01"]), "CT02");
assert.equal(gerarProximoSku("Copo Térmico Inox", ["CT99"]), "CT100");
assert.equal(gerarProximoSku("Copo Térmico Inox", ["CS05", "FO12"]), "CT01");
assert.equal(gerarProximoSku("Caixa de Som", ["CS01", "cs04"]), "CS05");

// 3. Testes de verificação de duplicidade
assert.equal(skuJaExiste("ct01", ["CT01", "CS02"]), true);
assert.equal(skuJaExiste("CT03", ["CT01", "CS02"]), false);
assert.equal(skuJaExiste("", ["CT01"]), false);

// 4. Testes de lucro e margem
const m = calcularLucroMargem(20, 50);
assert.equal(m.lucro_brl, 30);
assert.equal(m.margem_pct, 60);
assert.equal(m.markup_pct, 150);

// 5. Garantir listas não vazias
assert.ok(LOJA_CATEGORIES.length >= 15);
assert.ok(DEFAULT_SUPPLIERS.some((s) => s.name === "Atacajunto BH"));
assert.ok(DEFAULT_SUPPLIERS.some((s) => s.name === "Mercado Livre"));

console.log("TODOS OS TESTES DE SKU, CATEGORIAS E MARGEM PASSARAM COM SUCESSO!");
