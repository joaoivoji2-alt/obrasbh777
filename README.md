# Obras BH: Monitor Total

Dashboard de monitoramento urbano das obras de Belo Horizonte — tema Industrial High-Tech / Cyberpunk.

## 🚀 Deploy no GitHub Pages (passo a passo)

1. **Crie um repositório** no GitHub (ex: `obras-bh-monitor`)

2. **Faça upload dos 3 arquivos** (arraste para o repositório):
   - `index.html`
   - `style.css`
   - `app.js`

3. **Ative o GitHub Pages:**
   - Vá em `Settings` → `Pages`
   - Em **Source**, selecione `Deploy from a branch`
   - Branch: `main` | Folder: `/ (root)`
   - Clique **Save**

4. **Aguarde ~1 minuto** e acesse:
   ```
   https://SEU_USUARIO.github.io/obras-bh-monitor/
   ```

## 📊 Estratégia de dados (3 camadas)

| Camada | Fonte | Quando ativa |
|--------|-------|--------------|
| **Tier 1** | CKAN API do Portal Dados PBH (via proxy CORS) | Sempre que o portal estiver online |
| **Tier 2** | CSV direto do Portal (via proxy CORS + PapaParse) | Se a API falhar |
| **Tier 3** | Dados embutidos (~50 obras realistas) | Se o portal estiver offline |

O dashboard **nunca fica vazio** — o Tier 3 garante dados de demonstração.

## 🔧 Funcionalidades

- Mapa dark com tile CartoDB DarkMatter
- Marcadores laranja (obras públicas) e azul (licenciadas)
- Fallback espacial por Regional quando lat/lng não existe
- Filtros em tempo real: busca, regional, tipo, status
- KPIs animados no header
- Popups glassmorphism com detalhes de cada obra
- Status de conexão ao vivo

## ⚠️ Nota sobre CORS

O portal `dados.pbh.gov.br` **não serve headers CORS**, portanto um proxy público
(`api.allorigins.win`) é usado para contornar isso em produção estática.
Se quiser uma solução sem proxy, hospede um backend simples (Node/Python) que
sirva os dados e adicione os headers `Access-Control-Allow-Origin: *`.

## 📁 Estrutura

```
├── index.html   # Shell HTML, header, sidebar, map container
├── style.css    # Tema cyberpunk, glassmorphism, Leaflet overrides
└── app.js       # Fetch 3-tier, normalização, markers, filtros
```
