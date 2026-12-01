import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE = '/api-saude'
const ENDPOINT_PADRAO = '/cnes/tipounidades'

const DADOS_APOIO = [
  { codigo_tipo_unidade: 1, descricao_tipo_unidade: 'POSTO DE SAUDE' },
  { codigo_tipo_unidade: 2, descricao_tipo_unidade: 'CENTRO DE SAUDE / UNIDADE BASICA' },
  { codigo_tipo_unidade: 4, descricao_tipo_unidade: 'POLICLINICA' },
  { codigo_tipo_unidade: 5, descricao_tipo_unidade: 'HOSPITAL GERAL' },
  { codigo_tipo_unidade: 7, descricao_tipo_unidade: 'CLINICA / AMBULATORIO ESPECIALIZADO' },
  { codigo_tipo_unidade: 15, descricao_tipo_unidade: 'UNIDADE MISTA' },
  { codigo_tipo_unidade: 20, descricao_tipo_unidade: 'PRONTO SOCORRO GERAL' },
  { codigo_tipo_unidade: 73, descricao_tipo_unidade: 'PRONTO ATENDIMENTO' },
]

function extrairLista(payload) {
  if (Array.isArray(payload)) return payload
  if (!payload || typeof payload !== 'object') {
    return payload ? [payload] : []
  }
  for (const chave of ['tipounidades', 'estabelecimentos', 'dados', 'results', 'items', 'data']) {
    if (Array.isArray(payload[chave])) return payload[chave]
  }
  const primeiroArray = Object.values(payload).find(Array.isArray)
  if (primeiroArray) return primeiroArray
  return [payload]
}

function achatarObjeto(obj, prefixo = '', out = {}) {
  if (!obj || typeof obj !== 'object') return out
  for (const [chave, valor] of Object.entries(obj)) {
    const nome = prefixo ? `${prefixo}_${chave}` : chave
    if (valor !== null && typeof valor === 'object' && !Array.isArray(valor)) {
      achatarObjeto(valor, nome, out)
    } else if (!Array.isArray(valor)) {
      out[nome] = valor
    }
  }
  return out
}

function calcularStats(numeros) {
  if (!numeros.length) {
    return { count: 0, mean: null, median: null, min: null, max: null, std: null }
  }
  const ordenados = [...numeros].sort((a, b) => a - b)
  const count = ordenados.length
  const mean = ordenados.reduce((acc, n) => acc + n, 0) / count
  const meio = Math.floor(count / 2)
  const median =
    count % 2 !== 0
      ? ordenados[meio]
      : (ordenados[meio - 1] + ordenados[meio]) / 2
  const variancia =
    ordenados.reduce((acc, n) => acc + (n - mean) ** 2, 0) / count

  return {
    count,
    mean,
    median,
    min: ordenados[0],
    max: ordenados[count - 1],
    std: Math.sqrt(variancia),
  }
}

export default function App() {
  const [registos, setRegistos] = useState(DADOS_APOIO)
  const [fonteDados, setFonteDados] = useState(`API aberta CNES (${ENDPOINT_PADRAO})`)
  const [loading, setLoading] = useState(true)

  const [busca, setBusca] = useState('')
  const [codigoMinimo, setCodigoMinimo] = useState(1)

  useEffect(() => {
    let ativo = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 7000)

    async function carregarDados() {
      setLoading(true)
      try {
        const res = await fetch(`${API_BASE}${ENDPOINT_PADRAO}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)

        const json = await res.json()
        const listaBruta = extrairLista(json)
        const listaLimpa = listaBruta
          .map((item) => achatarObjeto(item))
          .filter((item) => Object.keys(item).length > 0)

        if (!ativo) return

        if (listaLimpa.length > 0) {
          setRegistos(listaLimpa)
          setFonteDados(`API aberta CNES (${ENDPOINT_PADRAO})`)
        } else {
          setRegistos(DADOS_APOIO)
          setFonteDados('Dados de apoio CNES (resposta vazia da API)')
        }
      } catch {
        if (ativo) {
          setRegistos(DADOS_APOIO)
          setFonteDados('Dados de apoio CNES (API externa indisponível ou timeout)')
        }
      } finally {
        clearTimeout(timer)
        if (ativo) setLoading(false)
      }
    }

    carregarDados()
    return () => {
      ativo = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const limitesCodigo = useMemo(() => {
    const codigos = registos
      .map((r) => Number(r.codigo_tipo_unidade))
      .filter((n) => Number.isFinite(n))
    if (!codigos.length) return { min: 1, max: 100 }
    return {
      min: Math.min(...codigos),
      max: Math.max(...codigos),
    }
  }, [registos])

  useEffect(() => {
    setCodigoMinimo((atual) =>
      atual < limitesCodigo.min || atual > limitesCodigo.max
        ? limitesCodigo.min
        : atual
    )
  }, [limitesCodigo])

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return registos.filter((item) => {
      const cod = Number(item.codigo_tipo_unidade)
      const passaCodigo = !Number.isFinite(cod) || cod >= codigoMinimo
      if (!passaCodigo) return false
      if (!termo) return true
      return Object.values(item).some((v) =>
        String(v ?? '').toLowerCase().includes(termo)
      )
    })
  }, [registos, busca, codigoMinimo])

  const valoresCodigo = useMemo(
    () =>
      filtrados
        .map((item) => Number(item.codigo_tipo_unidade))
        .filter((n) => Number.isFinite(n)),
    [filtrados]
  )

  const stats = useMemo(() => calcularStats(valoresCodigo), [valoresCodigo])

  const serie = useMemo(
    () =>
      filtrados
        .map((item, idx) => {
          const cod = Number(item.codigo_tipo_unidade)
          const desc = String(item.descricao_tipo_unidade || `Registro ${idx + 1}`)
          return {
            codigo: Number.isFinite(cod) ? cod : idx + 1,
            rotuloCurto: `${Number.isFinite(cod) ? `#${cod}` : ''} ${desc.slice(0, 11)}`.trim(),
            descricaoCompleta: desc,
            valor: Number.isFinite(cod) ? cod : 0,
          }
        })
        .slice(0, 20),
    [filtrados]
  )

  const maiorValor = useMemo(() => {
    if (!serie.length) return 1
    return Math.max(...serie.map((d) => d.valor), 1)
  }, [serie])

  const colunas = useMemo(() => {
    if (!filtrados.length) return []
    return Object.keys(filtrados[0])
  }, [filtrados])

  function limparFiltros() {
    setBusca('')
    setCodigoMinimo(limitesCodigo.min)
  }

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <span className="badge">CNES · Vite + React</span>
        <h2>Filtros</h2>

        <div className="filter-group">
          <label htmlFor="busca">Buscar tipologia ou código</label>
          <input
            id="busca"
            type="text"
            placeholder="Ex.: HOSPITAL, UNIDADE ou 5"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label htmlFor="codMin">
            Código mínimo: <strong>{codigoMinimo}</strong>
          </label>
          <input
            id="codMin"
            type="range"
            min={limitesCodigo.min}
            max={limitesCodigo.max}
            value={codigoMinimo}
            onChange={(e) => setCodigoMinimo(Number(e.target.value))}
          />
        </div>

        <button
          type="button"
          className="btn-reset"
          onClick={limparFiltros}
        >
          Limpar filtros
        </button>

        <p className="muted">
          <strong>Fonte:</strong> {loading ? 'Carregando dados…' : fonteDados}
        </p>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div>
            <h1>Tipologias de Unidades de Saúde (CNES)</h1>
            <p className="pergunta">
              <strong>Pergunta de saúde pública:</strong> Como se organizam os códigos e
              descrições das tipologias de unidades de saúde no catálogo do CNES (
              <code>{ENDPOINT_PADRAO}</code>) sob diferentes filtros, e o que esses
              dados permitem — ou não permitem — avaliar sobre a rede de saúde?
            </p>
          </div>
          <div className="status-box">{filtrados.length} registro(s)</div>
        </header>

        <section className="kpi-grid">
          <div className="kpi-card">
            <span>Observações</span>
            <strong>{stats.count}</strong>
          </div>
          <div className="kpi-card">
            <span>Média (código)</span>
            <strong>{stats.mean !== null ? stats.mean.toFixed(2) : '—'}</strong>
          </div>
          <div className="kpi-card">
            <span>Mediana (código)</span>
            <strong>{stats.median !== null ? stats.median.toFixed(2) : '—'}</strong>
          </div>
          <div className="kpi-card">
            <span>Mín / Máx</span>
            <strong>
              {stats.min !== null ? `${stats.min} / ${stats.max}` : '—'}
            </strong>
          </div>
          <div className="kpi-card">
            <span>Desvio padrão</span>
            <strong>{stats.std !== null ? stats.std.toFixed(2) : '—'}</strong>
          </div>
        </section>

        <section className="card-bloco">
          <h2>Código por tipologia (até 20 registros exibidos)</h2>
          {serie.length ? (
            <div className="chart-container">
              <svg
                viewBox={`0 0 ${serie.length * 92 + 30} 205`}
                className="svg-chart"
              >
                {serie.map((d, i) => {
                  const altura = Math.max((d.valor / maiorValor) * 120, 8)
                  const x = i * 92 + 24
                  const y = 152 - altura
                  return (
                    <g key={`${d.codigo}-${i}`}>
                      <text
                        x={x + 22}
                        y={y - 6}
                        textAnchor="middle"
                        className="bar-label"
                      >
                        {d.valor}
                      </text>
                      <rect
                        x={x}
                        y={y}
                        width="44"
                        height={altura}
                        rx="5"
                        className="bar-rect"
                      />
                      <text
                        x={x + 22}
                        y="174"
                        textAnchor="middle"
                        className="bar-label"
                      >
                        {d.rotuloCurto}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          ) : (
            <p className="muted">
              Nenhum registro corresponde aos filtros atuais. Clique em &ldquo;Limpar
              filtros&rdquo; para voltar ao conjunto completo.
            </p>
          )}
        </section>

        <section className="card-bloco">
          <h2>Tabela de registros</h2>
          {filtrados.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {colunas.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((row, idx) => (
                    <tr key={idx}>
                      {colunas.map((col) => (
                        <td key={col}>{String(row[col] ?? '—')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">Nenhum registro encontrado com os filtros atuais.</p>
          )}
        </section>

        <section className="card-bloco conclusao-bloco">
          <h2>Conclusão e limites da análise</h2>
          <p>
            No recorte filtrado (<strong>{fonteDados}</strong>), há{' '}
            <strong>{filtrados.length}</strong> tipologia(s) exibida(s).
            {stats.count > 0
              ? ` Considerando o campo "codigo_tipo_unidade" como variável numérica de referência, a média é ${stats.mean.toFixed(2)}, a mediana é ${stats.median.toFixed(2)}, o desvio padrão é ${stats.std.toFixed(2)} e os códigos variam de ${stats.min} a ${stats.max}.`
              : ' Não há valores numéricos válidos para o filtro selecionado.'}
          </p>
          <p className="limitacoes">
            <strong>Limites da análise:</strong> O endpoint <code>{ENDPOINT_PADRAO}</code>{' '}
            apresenta apenas uma tabela de referência de categorias cadastrais do CNES —
            não mostra quantas unidades existem na prática, onde estão localizadas por
            município ou UF, quantos profissionais ou leitos possuem nem o volume de
            atendimentos. Além disso, o código da tipologia serve para identificação
            cadastral, não para medir necessidade em saúde ou cobertura assistencial.
            Quando a API aberta do Ministério da Saúde não responde a tempo ou fica
            indisponível, o painel utiliza dados de apoio para manter a exploração
            interativa funcional.
          </p>
        </section>
      </main>
    </div>
  )
}