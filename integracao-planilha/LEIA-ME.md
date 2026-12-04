# Catálogo ← Planilha Mestre (Rev01 · 04/12/2026)

O site (`index.html` e `catalogo-completo.html`) lê a **mesma planilha do atendente virtual**
(aba **Imóveis** da *Planilha Mestre de Disponibilidade*). A Emilly atualiza a planilha e o site
acompanha em até 5 min. Não é preciso mexer no código.

## O que vai para o site

| Status na planilha | No site |
|---|---|
| Disponível | card completo + WhatsApp |
| Reservada | card com selo **RESERVADA** |
| Vendida | só risca no quadro de lotes (sem preço) |
| Em obra / Validar / vazio | não aparece |

Colunas publicadas: ID, Empreendimento, Endereço, Casa, Quartos, Suíte, Áreas, Valor de venda,
Valor de avaliação, Condição especial, Status, Link fotos, Latitude/Longitude e Atualizado em.
**Não** saem: Chaveiro, Telefone do chaveiro, Observação, Obra, Atualizado por.

Os dados de empreendimento que a planilha não tem (descrição, PDF do projeto, situação da obra,
entrada 20%/financiamento 80% do AT Home, WhatsApp do Célio) ficam em `dados.js` → `EMPREENDIMENTOS`.
Empreendimento novo sem cadastro ali aparece com card padrão (quartos e áreas da planilha).

## Instalação (uma vez, ~5 min)

1. Entre em <https://script.google.com> logado como **iago.egma@gmail.com** (dono da planilha)
   → **Novo projeto** → renomeie para `Catálogo IS ← Planilha Mestre`.
2. ⚙️ **Configurações do projeto** → marque *Mostrar o arquivo de manifesto appsscript.json*.
3. Substitua `appsscript.json` e `Código.gs` pelo conteúdo de `appsscript.json` e `Catalogo.gs` desta pasta.
4. Selecione **`testar`** → **Executar** → autorize (*Avançado → Acessar*). O log lista o que vai para o site.
5. **Implantar → Nova implantação** → tipo **App da Web** → *Executar como: Eu* · *Quem pode acessar: Qualquer pessoa* → **Implantar**.
6. Copie a **URL do app da web** (termina em `/exec`) e cole em `dados.js`, na linha `const API_URL = "";`.

Alterou o `Catalogo.gs` depois? **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão**. Assim a URL continua a mesma.

## Fallback

- Se a planilha não responder, o site mostra a última lista salva no navegador com um aviso.
- Na primeira visita sem resposta, usa `imoveis.json`, um retrato do repositório, também com aviso.
- `?atualizar=1` no fim do link do site ignora o cache de 5 min do script.
- `?fonte=arquivo.json` carrega um JSON de teste.
