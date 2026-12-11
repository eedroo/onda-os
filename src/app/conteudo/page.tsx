'use client'

import { Fragment, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type DragEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Megaphone, Plus, Loader2, ChevronLeft, ChevronRight, CalendarDays, CalendarRange, List, Columns3,
  KanbanSquare, Grid3x3, Search, Settings2, Download, Upload, CopyPlus, Lightbulb, Images, MessageSquare, Clock,
  AlertTriangle, CheckCircle2, Trash2, X,
} from 'lucide-react'
import { clientesService, usuariosService, type Cliente, type Usuario } from '@/lib/db'
import {
  CANAIS, CANAL_POR_ID, FORMATOS, STATUS_PUBLICACAO, STATUS_POR_ID, MESES_PT, DIAS_SEMANA_PT,
  publicacoesService, planosConteudoService,
  capaPublicacao, isoData, parseIsoData, pad2, deslocarMeses, formatarDataCurta,
  type Publicacao, type PlanoConteudo, type CanalId, type FormatoId, type PublicacaoStatus,
} from '@/lib/conteudo'
import { prepararImportacaoCSV, type LinhaImportada } from '@/lib/conteudoImportCsv'
import { PageHeader } from '@/components/ui/PageHeader'
import { PublicacaoEditor } from '@/components/conteudo/PublicacaoEditor'
import { PlanoConteudoModal, Modal } from '@/components/conteudo/ConteudoModais'
import { PostMockup } from '@/components/conteudo/PostMockup'

type Vista = 'calendario' | 'semana' | 'lista' | 'canal' | 'estado' | 'feed'

const VISTAS: { id: Vista; label: string; icon: typeof List }[] = [
  { id: 'calendario', label: 'Mês', icon: CalendarDays },
  { id: 'semana', label: 'Semana', icon: CalendarRange },
  { id: 'lista', label: 'Lista', icon: List },
  { id: 'canal', label: 'Por canal', icon: Columns3 },
  { id: 'estado', label: 'Por estado', icon: KanbanSquare },
  { id: 'feed', label: 'Feed', icon: Grid3x3 },
]

const CHAVE_VISTA = 'onda-conteudo-vista'

function Carregando() {
  return <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center' }}><Loader2 size={20} className="animate-spin" style={{ color: 'var(--accent-blue)' }} /></div>
}

function inicioSemana(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dia = r.getDay()
  r.setDate(r.getDate() - (dia === 0 ? 6 : dia - 1)) // semana começa à segunda
  return r
}

function ConteudoConteudo() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [publicacoes, setPublicacoes] = useState<Publicacao[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [planos, setPlanos] = useState<Record<string, PlanoConteudo>>({})
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [loading, setLoading] = useState(true)

  const [clienteId, setClienteId] = useState(searchParams.get('cliente') || '')
  const [vista, setVista] = useState<Vista>('calendario')
  const [ref, setRef] = useState(() => new Date())
  const [filtroCanal, setFiltroCanal] = useState<CanalId | ''>('')
  const [filtroStatus, setFiltroStatus] = useState<PublicacaoStatus | ''>('')
  const [filtroFormato, setFiltroFormato] = useState<FormatoId | ''>('')
  const [filtroPilar, setFiltroPilar] = useState('')
  const [busca, setBusca] = useState('')

  const [editando, setEditando] = useState<Partial<Publicacao> | null>(null)
  const [modal, setModal] = useState<'plano' | null>(null)
  const [previaImportacao, setPreviaImportacao] = useState<LinhaImportada[] | null>(null)
  const [guardandoImportacao, setGuardandoImportacao] = useState(false)
  const inputCsvRef = useRef<HTMLInputElement>(null)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [apagandoSelecao, setApagandoSelecao] = useState(false)
  const [mostrarIdeias, setMostrarIdeias] = useState(true)

  const mes = ref.getMonth() + 1
  const ano = ref.getFullYear()

  useEffect(() => {
    const v = localStorage.getItem(CHAVE_VISTA) as Vista | null
    if (v && VISTAS.some(x => x.id === v)) setVista(v)
  }, [])
  useEffect(() => { localStorage.setItem(CHAVE_VISTA, vista) }, [vista])
  // A seleção só é visível na vista Lista — limpa ao sair de lá para não
  // ficarem publicações "seleccionadas" escondidas sem o utilizador saber.
  useEffect(() => { if (vista !== 'lista') setSelecionados(new Set()) }, [vista])

  useEffect(() => {
    const url = clienteId ? `/conteudo?cliente=${clienteId}` : '/conteudo'
    router.replace(url, { scroll: false })
  }, [clienteId, router])

  useEffect(() => { load() }, [])

  async function load() {
    try {
      const [p, c, pl, u] = await Promise.all([
        publicacoesService.getAll(), clientesService.getAll(), planosConteudoService.getAll(),
        usuariosService.getAll().catch(() => [] as Usuario[]),
      ])
      setPublicacoes(p)
      setClientes(c.filter(x => x.status !== 'CANCELADO').sort((x, y) => x.empresa.localeCompare(y.empresa)))
      setPlanos(Object.fromEntries(pl.map(x => [x.clienteId, x])))
      setUsuarios(u)
    } catch (e) { console.error(e); toast.error('Erro ao carregar conteúdos') }
    finally { setLoading(false) }
  }

  const clienteSel = clientes.find(c => c.id === clienteId)
  const planoSel = clienteId ? planos[clienteId] : undefined

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return publicacoes.filter(p =>
      (!clienteId || p.clienteId === clienteId) &&
      (!filtroCanal || p.canais.includes(filtroCanal)) &&
      (!filtroStatus || p.status === filtroStatus) &&
      (!filtroFormato || p.formato === filtroFormato) &&
      (!filtroPilar || p.pilar === filtroPilar) &&
      (!q || [p.titulo, p.copy, p.hashtags, p.clienteNome, p.campanha].some(t => t?.toLowerCase().includes(q)))
    )
  }, [publicacoes, clienteId, filtroCanal, filtroStatus, filtroFormato, filtroPilar, busca])

  const chaveMes = `${ano}-${pad2(mes)}`
  const doMes = useMemo(() => filtradas.filter(p => p.data?.startsWith(chaveMes)), [filtradas, chaveMes])
  const ideias = useMemo(() => filtradas.filter(p => !p.data).sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)), [filtradas])
  const pilares = useMemo(() => Array.from(new Set(publicacoes.filter(p => !clienteId || p.clienteId === clienteId).map(p => p.pilar).filter(Boolean) as string[])).sort(), [publicacoes, clienteId])

  function ordenar(lista: Publicacao[]) {
    return [...lista].sort((a, b) => `${a.data || '9'}${a.hora || '99'}`.localeCompare(`${b.data || '9'}${b.hora || '99'}`))
  }

  // ─── Acções ───
  function abrirNova(extra: Partial<Publicacao> = {}) {
    setEditando({ clienteId: clienteId || undefined, ...extra })
  }

  function onSaved(p: Publicacao, novo: boolean) {
    setPublicacoes(prev => novo ? [...prev, p] : prev.map(x => x.id === p.id ? { ...x, ...p } : x))
  }

  async function mover(id: string, alteracoes: Partial<Publicacao>) {
    const anterior = publicacoes.find(p => p.id === id)
    if (!anterior) return
    setPublicacoes(prev => prev.map(p => p.id === id ? { ...p, ...alteracoes } : p))
    try { await publicacoesService.update(id, alteracoes) }
    catch (e) { console.error(e); toast.error('Erro ao actualizar'); setPublicacoes(prev => prev.map(p => p.id === id ? anterior : p)) }
  }

  async function duplicarMesAnterior() {
    if (!clienteSel) { toast.error('Escolhe um cliente primeiro'); return }
    const anterior = deslocarMeses(`${chaveMes}-01`, -1).slice(0, 7)
    const origem = publicacoes.filter(p => p.clienteId === clienteId && p.data?.startsWith(anterior))
    if (!origem.length) { toast.error(`Sem publicações em ${MESES_PT[parseIsoData(`${anterior}-01`).getMonth()]} para duplicar`); return }
    if (!confirm(`Duplicar ${origem.length} publicações do mês anterior para ${MESES_PT[mes - 1]}? (ficam como rascunho)`)) return
    const novas = origem.map(p => {
      const { id: _i, createdAt: _c, updatedAt: _u, ...resto } = p
      return {
        ...resto, data: deslocarMeses(p.data!, 1), status: 'RASCUNHO' as PublicacaoStatus,
        comentarios: [], linkPublicado: undefined,
        checklist: (p.checklist || []).map(c => ({ ...c, feito: false })),
      }
    })
    await publicacoesService.criarVarias(novas)
    toast.success(`${novas.length} publicações duplicadas`)
    setLoading(true)
    load()
  }

  function exportarCSV() {
    const lista = ordenar(vista === 'lista' || vista === 'calendario' ? doMes : filtradas)
    const esc = (s?: string) => `"${(s || '').replace(/"/g, '""')}"`
    const linhas = [
      ['Data', 'Hora', 'Cliente', 'Título', 'Canais', 'Formato', 'Estado', 'Pilar', 'Campanha', 'Copy', 'Hashtags', 'CTA', 'Link destino', 'Media', 'Drive'].map(esc).join(';'),
      ...lista.map(p => [
        p.data, p.hora, p.clienteNome, p.titulo, p.canais.map(c => CANAL_POR_ID[c]?.label).join(', '),
        FORMATOS[p.formato]?.label, STATUS_POR_ID[p.status]?.label, p.pilar, p.campanha, p.copy, p.hashtags, p.cta,
        p.linkDestino, (p.media || []).map(m => m.url).join(' '), p.driveUrl,
      ].map(esc).join(';')),
    ]
    const blob = new Blob(['﻿' + linhas.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `conteudo-${clienteSel?.empresa.replace(/\s+/g, '-').toLowerCase() || 'todos'}-${chaveMes}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function escolherFicheiroCsv() {
    inputCsvRef.current?.click()
  }

  function ficheiroCsvSelecionado(e: ChangeEvent<HTMLInputElement>) {
    const ficheiro = e.target.files?.[0]
    e.target.value = '' // permite voltar a escolher o mesmo ficheiro depois
    if (!ficheiro) return
    const leitor = new FileReader()
    leitor.onload = () => {
      const texto = typeof leitor.result === 'string' ? leitor.result : ''
      const linhas = prepararImportacaoCSV(texto, clientes, clienteId || undefined)
      if (!linhas.length) { toast.error('Não encontrei linhas de dados neste CSV'); return }
      setPreviaImportacao(linhas)
    }
    leitor.onerror = () => toast.error('Não foi possível ler o ficheiro')
    leitor.readAsText(ficheiro, 'utf-8')
  }

  async function confirmarImportacao() {
    if (!previaImportacao) return
    const validas = previaImportacao.map(l => l.publicacao).filter((p): p is NonNullable<typeof p> => p !== null)
    if (!validas.length) return
    setGuardandoImportacao(true)
    try {
      await publicacoesService.criarVarias(validas)
      toast.success(`${validas.length} publicações importadas`)
      setPreviaImportacao(null)
      setLoading(true)
      load()
    } catch (e) {
      console.error(e)
      toast.error('Erro ao importar o CSV')
    } finally {
      setGuardandoImportacao(false)
    }
  }

  function alternarSelecao(id: string) {
    setSelecionados(prev => {
      const s = new Set(prev)
      if (s.has(id)) s.delete(id); else s.add(id)
      return s
    })
  }

  function limparSelecao() {
    setSelecionados(new Set())
  }

  async function apagarSelecionadas() {
    if (!selecionados.size) return
    const n = selecionados.size
    if (!confirm(`Apagar ${n} publicaç${n === 1 ? 'ão' : 'ões'}? Esta ação não pode ser desfeita.`)) return
    setApagandoSelecao(true)
    try {
      await publicacoesService.apagarVarias(Array.from(selecionados))
      setPublicacoes(prev => prev.filter(p => !selecionados.has(p.id!)))
      toast.success(`${n} publicaç${n === 1 ? 'ão apagada' : 'ões apagadas'}`)
      limparSelecao()
    } catch (e) {
      console.error(e)
      toast.error('Erro ao apagar as publicações')
    } finally {
      setApagandoSelecao(false)
    }
  }

  function navegar(dir: -1 | 1) {
    if (vista === 'semana') setRef(r => new Date(r.getFullYear(), r.getMonth(), r.getDate() + 7 * dir))
    else setRef(r => new Date(r.getFullYear(), r.getMonth() + dir, 1))
  }

  if (loading) return <Carregando />

  // ─── Resumo / metas ───
  const contagemStatus = STATUS_PUBLICACAO.map(s => ({ ...s, n: doMes.filter(p => p.status === s.id).length })).filter(s => s.n > 0)
  const metas = planoSel?.metas || []

  const semanaIni = inicioSemana(ref)
  const semanaFim = new Date(semanaIni.getFullYear(), semanaIni.getMonth(), semanaIni.getDate() + 6)
  const tituloPeriodo = vista === 'semana'
    ? `${semanaIni.getDate()} ${MESES_PT[semanaIni.getMonth()].slice(0, 3)} – ${semanaFim.getDate()} ${MESES_PT[semanaFim.getMonth()].slice(0, 3)} ${semanaFim.getFullYear()}`
    : `${MESES_PT[mes - 1]} ${ano}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: 'var(--bg-base)' }}>
      <PageHeader title="Conteúdo" icon={Megaphone} subtitle="Calendário editorial e planeamento de publicações dos clientes"
        actions={<>
          <button onClick={() => abrirNova()} className="btn btn-primary"><Plus size={13} /> Nova publicação</button>
        </>} />

      {/* Barra de controlo */}
      <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select className="select" value={clienteId} onChange={e => setClienteId(e.target.value)} style={{ width: 210 }}>
            <option value="">Todos os clientes</option>
            {clientes.map(c => <option key={c.id} value={c.id}>{c.empresa}</option>)}
          </select>
          {clienteSel && <button onClick={() => setModal('plano')} className="btn btn-ghost" title="Plano de conteúdo do cliente"><Settings2 size={13} /> Plano</button>}

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 4 }}>
            <button onClick={() => navegar(-1)} className="btn btn-ghost" style={{ padding: '5px 8px' }}><ChevronLeft size={13} /></button>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', minWidth: 150, textAlign: 'center' }}>{tituloPeriodo}</div>
            <button onClick={() => navegar(1)} className="btn btn-ghost" style={{ padding: '5px 8px' }}><ChevronRight size={13} /></button>
            <button onClick={() => setRef(new Date())} className="btn btn-ghost" style={{ fontSize: 11 }}>Hoje</button>
          </div>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 10, backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
            {VISTAS.map(v => (
              <button key={v.id} onClick={() => setVista(v.id)} title={v.label} style={{
                display: 'flex', alignItems: 'center', gap: 5, padding: '5px 9px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 11.5,
                backgroundColor: vista === v.id ? 'var(--bg-card)' : 'transparent', color: vista === v.id ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: vista === v.id ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', fontWeight: vista === v.id ? 500 : 400,
              }}><v.icon size={12} /><span className="onda-hide-mobile">{v.label}</span></button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 200 }}>
            <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)' }} />
            <input className="input" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Pesquisar…" style={{ paddingLeft: 26 }} />
          </div>
          <select className="select" value={filtroCanal} onChange={e => setFiltroCanal(e.target.value as CanalId | '')} style={{ width: 150 }}>
            <option value="">Todos os canais</option>
            {CANAIS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <select className="select" value={filtroStatus} onChange={e => setFiltroStatus(e.target.value as PublicacaoStatus | '')} style={{ width: 160 }}>
            <option value="">Todos os estados</option>
            {STATUS_PUBLICACAO.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select className="select" value={filtroFormato} onChange={e => setFiltroFormato(e.target.value as FormatoId | '')} style={{ width: 140 }}>
            <option value="">Todos os formatos</option>
            {(Object.keys(FORMATOS) as FormatoId[]).map(f => <option key={f} value={f}>{FORMATOS[f].label}</option>)}
          </select>
          {pilares.length > 0 && (
            <select className="select" value={filtroPilar} onChange={e => setFiltroPilar(e.target.value)} style={{ width: 140 }}>
              <option value="">Todos os pilares</option>
              {pilares.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          )}
          {(filtroCanal || filtroStatus || filtroFormato || filtroPilar || busca) && (
            <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => { setFiltroCanal(''); setFiltroStatus(''); setFiltroFormato(''); setFiltroPilar(''); setBusca('') }}>Limpar filtros</button>
          )}
          <div style={{ flex: 1 }} />
          {clienteSel && <button onClick={duplicarMesAnterior} className="btn btn-ghost" title="Copiar as publicações do mês anterior para este mês"><CopyPlus size={12} /> Duplicar mês anterior</button>}
          <input ref={inputCsvRef} type="file" accept=".csv,text/csv" onChange={ficheiroCsvSelecionado} style={{ display: 'none' }} />
          <button onClick={escolherFicheiroCsv} className="btn btn-ghost" title="Importar de um CSV (ex: plano feito fora da app)"><Upload size={12} /> Importar CSV</button>
          <button onClick={exportarCSV} className="btn btn-ghost" title="Exportar para Excel/Sheets"><Download size={12} /> CSV</button>
        </div>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 20, minWidth: 0 }}>
        {/* Resumo */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <div className="card" style={{ padding: '10px 14px', minWidth: 120 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Publicações no mês</div>
            <div style={{ fontSize: 20, fontWeight: 600, color: 'var(--text-primary)' }}>{doMes.length}</div>
          </div>
          {metas.length > 0 && (
            <div className="card" style={{ padding: '10px 14px', flex: '1 1 260px' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Metas do plano — {clienteSel?.empresa}</div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {metas.map(m => {
                  const feito = publicacoes.filter(p => p.clienteId === clienteId && p.data?.startsWith(chaveMes) && p.canais.includes(m.canal)).length
                  const pct = Math.min(100, Math.round((feito / Math.max(m.quantidade, 1)) * 100))
                  const c = CANAL_POR_ID[m.canal]
                  return (
                    <div key={m.canal} style={{ minWidth: 110 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                        <span style={{ color: c.cor, fontWeight: 500 }}>{c.label}</span>
                        <span style={{ color: feito >= m.quantidade ? 'var(--accent-green)' : 'var(--text-muted)' }}>{feito}/{m.quantidade}</span>
                      </div>
                      <div style={{ height: 4, borderRadius: 2, backgroundColor: 'var(--bg-input)' }}>
                        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 2, backgroundColor: feito >= m.quantidade ? 'var(--accent-green)' : c.cor }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          {clienteSel && !planoSel && (
            <button onClick={() => setModal('plano')} className="card" style={{ padding: '10px 14px', cursor: 'pointer', textAlign: 'left', borderStyle: 'dashed', color: 'var(--text-muted)', fontSize: 12 }}>
              <Settings2 size={13} style={{ verticalAlign: -2, marginRight: 4 }} /> Definir plano de conteúdo<br />
              <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>metas por canal, pilares, tom de voz…</span>
            </button>
          )}
          {contagemStatus.length > 0 && (
            <div className="card" style={{ padding: '10px 14px', flex: '1 1 260px' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Por estado</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {contagemStatus.map(s => (
                  <button key={s.id} onClick={() => setFiltroStatus(filtroStatus === s.id ? '' : s.id)} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, padding: '2px 8px', borderRadius: 10, cursor: 'pointer', border: `1px solid ${filtroStatus === s.id ? s.cor : 'var(--border-subtle)'}`, backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: s.cor }} />{s.label} <b>{s.n}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {vista === 'lista' && selecionados.size > 0 && (
          <div className="card" style={{ padding: '8px 14px', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, borderColor: 'var(--accent-red)' }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{selecionados.size} selecionada{selecionados.size === 1 ? '' : 's'}</span>
            <button onClick={apagarSelecionadas} disabled={apagandoSelecao} className="btn btn-danger" style={{ fontSize: 11 }}>
              {apagandoSelecao ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Apagar selecionadas
            </button>
            <button onClick={limparSelecao} className="btn btn-ghost" style={{ fontSize: 11 }}><X size={12} /> Limpar seleção</button>
          </div>
        )}

        {vista === 'calendario' && (
          <div style={{ display: 'grid', gridTemplateColumns: mostrarIdeias ? 'minmax(0,1fr) 230px' : 'minmax(0,1fr)', gap: 14, alignItems: 'start' }} className="onda-grid-stack">
            <VistaCalendario mes={mes} ano={ano} pubs={doMes} onAbrir={p => setEditando(p)} onNova={data => abrirNova({ data })} onMover={(id, data) => mover(id, { data, ...(publicacoes.find(p => p.id === id)?.status === 'IDEIA' ? { status: 'RASCUNHO' as PublicacaoStatus } : {}) })} mostrarCliente={!clienteId}
              extra={<button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setMostrarIdeias(v => !v)}><Lightbulb size={12} /> {mostrarIdeias ? 'Esconder' : 'Mostrar'} ideias ({ideias.length})</button>} />
            {mostrarIdeias && <PainelIdeias ideias={ideias} onAbrir={p => setEditando(p)} onNova={() => abrirNova({ status: 'IDEIA' })} onSoltar={id => mover(id, { data: undefined, hora: undefined, status: 'IDEIA' })} mostrarCliente={!clienteId} />}
          </div>
        )}
        {vista === 'semana' && <VistaSemana inicio={semanaIni} pubs={filtradas} onAbrir={p => setEditando(p)} onNova={data => abrirNova({ data })} onMover={(id, data) => mover(id, { data })} mostrarCliente={!clienteId} />}
        {vista === 'lista' && (
          <VistaLista pubs={ordenar(doMes)} ideias={ideias} onAbrir={p => setEditando(p)} onStatus={(id, status) => mover(id, { status })} mostrarCliente={!clienteId}
            selecionados={selecionados} onAlternarSelecao={alternarSelecao} onSelecionarTodos={ids => setSelecionados(new Set(ids))} />
        )}
        {vista === 'canal' && <VistaPorCanal pubs={ordenar(doMes)} canais={filtroCanal ? [filtroCanal] : (metas.length ? metas.map(m => m.canal) : CANAIS.map(c => c.id).filter(c => doMes.some(p => p.canais.includes(c))))} onAbrir={p => setEditando(p)} mostrarCliente={!clienteId} />}
        {vista === 'estado' && <VistaPorEstado pubs={ordenar([...doMes, ...ideias])} onAbrir={p => setEditando(p)} onStatus={(id, status) => mover(id, { status })} mostrarCliente={!clienteId} />}
        {vista === 'feed' && <VistaFeed pubs={filtradas} clienteSel={clienteSel} canal={filtroCanal || 'instagram'} onAbrir={p => setEditando(p)} />}
      </div>

      {editando && (
        <PublicacaoEditor inicial={editando} clientes={clientes} planos={planos} usuarios={usuarios}
          onClose={() => setEditando(null)} onSaved={onSaved}
          onDeleted={id => setPublicacoes(prev => prev.filter(p => p.id !== id))} />
      )}
      {modal === 'plano' && clienteSel && (
        <PlanoConteudoModal cliente={clienteSel} plano={planoSel} onClose={() => setModal(null)} onSaved={p => setPlanos(prev => ({ ...prev, [p.clienteId]: p }))} />
      )}
      {previaImportacao && (
        <Modal
          titulo={<><Upload size={15} /> Importar CSV</>}
          onClose={() => !guardandoImportacao && setPreviaImportacao(null)}
          largura={640}
          rodape={<>
            <button onClick={() => setPreviaImportacao(null)} disabled={guardandoImportacao} className="btn btn-ghost">Cancelar</button>
            <button onClick={confirmarImportacao} disabled={guardandoImportacao || !previaImportacao.some(l => l.publicacao)} className="btn btn-primary">
              {guardandoImportacao ? <Loader2 size={12} className="animate-spin" /> : null}
              Importar {previaImportacao.filter(l => l.publicacao).length} publicaç{previaImportacao.filter(l => l.publicacao).length === 1 ? 'ão' : 'ões'}
            </button>
          </>}
        >
          <div style={{ display: 'flex', gap: 14, marginBottom: 14, fontSize: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--accent-green)' }}>
              <CheckCircle2 size={13} /> {previaImportacao.filter(l => l.publicacao).length} prontas a importar
            </span>
            {previaImportacao.some(l => !l.publicacao) && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: 'var(--accent-red)' }}>
                <AlertTriangle size={13} /> {previaImportacao.filter(l => !l.publicacao).length} ignoradas
              </span>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 360, overflowY: 'auto' }}>
            {previaImportacao.map(l => (
              <div key={l.linha} style={{
                display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 10px', borderRadius: 6, fontSize: 11.5,
                backgroundColor: l.publicacao ? 'var(--bg-input)' : 'color-mix(in srgb, var(--accent-red) 8%, var(--bg-input))',
              }}>
                <span style={{ color: 'var(--text-faint)', flexShrink: 0, minWidth: 28 }}>#{l.linha}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {l.publicacao ? l.publicacao.titulo : <span style={{ color: 'var(--accent-red)' }}>Linha ignorada</span>}
                  </div>
                  {l.avisos.length > 0 && (
                    <div style={{ color: l.publicacao ? 'var(--accent-amber)' : 'var(--accent-red)', marginTop: 2 }}>
                      {l.avisos.join(' · ')}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}

// ─── Componentes de cartão ──────────────────────────────────────────────────

function PontosCanais({ canais }: { canais: CanalId[] }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2, flexShrink: 0 }}>
      {canais.map(c => <span key={c} title={CANAL_POR_ID[c]?.label} style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: CANAL_POR_ID[c]?.cor }} />)}
    </span>
  )
}

function onDragStart(e: DragEvent, id: string) {
  e.dataTransfer.setData('text/plain', id)
  e.dataTransfer.effectAllowed = 'move'
}

function ChipPublicacao({ p, onAbrir, mostrarCliente }: { p: Publicacao; onAbrir: (p: Publicacao) => void; mostrarCliente: boolean }) {
  const st = STATUS_POR_ID[p.status]
  return (
    <button draggable onDragStart={e => onDragStart(e, p.id!)} onClick={() => onAbrir(p)}
      title={`${p.hora || ''} ${p.titulo} — ${st.label}${mostrarCliente ? ` · ${p.clienteNome}` : ''}`}
      style={{
        display: 'flex', alignItems: 'center', gap: 4, width: '100%', textAlign: 'left', cursor: 'grab',
        fontSize: 10, padding: '3px 5px', borderRadius: 4, border: 'none',
        borderLeft: `3px solid ${st.cor}`, backgroundColor: 'var(--bg-input)', color: 'var(--text-secondary)',
        opacity: p.status === 'PUBLICADO' ? 0.65 : 1,
      }}>
      <PontosCanais canais={p.canais} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
        {p.hora && <span style={{ color: 'var(--text-faint)' }}>{p.hora} </span>}
        {mostrarCliente && <b style={{ fontWeight: 600 }}>{p.clienteNome.split(' ')[0]} · </b>}
        {p.titulo}
      </span>
    </button>
  )
}

function CartaoPublicacao({ p, onAbrir, mostrarCliente, compacto, draggable = true }: { p: Publicacao; onAbrir: (p: Publicacao) => void; mostrarCliente: boolean; compacto?: boolean; draggable?: boolean }) {
  const capa = capaPublicacao(p)
  const st = STATUS_POR_ID[p.status]
  const feitos = (p.checklist || []).filter(c => c.feito).length
  return (
    <div draggable={draggable} onDragStart={e => onDragStart(e, p.id!)} onClick={() => onAbrir(p)} className="card"
      style={{ padding: 8, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, borderLeft: `3px solid ${st.cor}` }}>
      {capa && !compacto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={capa} alt="" referrerPolicy="no-referrer" loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 6, backgroundColor: 'var(--bg-input)' }}
          onError={e => { e.currentTarget.style.display = 'none' }} />
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <PontosCanais canais={p.canais} />
        <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{FORMATOS[p.formato]?.icon} {FORMATOS[p.formato]?.label}</span>
        {p.data && <span style={{ fontSize: 10, color: 'var(--text-faint)', marginLeft: 'auto' }}>{formatarDataCurta(p.data)}{p.hora ? ` · ${p.hora}` : ''}</span>}
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.35 }}>{p.titulo}</div>
      {mostrarCliente && <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{p.clienteNome}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 10, color: st.cor, fontWeight: 500 }}>● {st.label}</span>
        {p.pilar && <span className="pill pill-gray">{p.pilar}</span>}
        <span style={{ flex: 1 }} />
        {(p.media?.length || 0) > 0 && <span style={{ fontSize: 10, color: 'var(--text-faint)', display: 'flex', alignItems: 'center', gap: 2 }}><Images size={10} />{p.media!.length}</span>}
        {(p.comentarios?.length || 0) > 0 && <span style={{ fontSize: 10, color: p.comentarios!.some(c => c.origem === 'cliente') ? 'var(--accent-amber)' : 'var(--text-faint)', display: 'flex', alignItems: 'center', gap: 2 }}><MessageSquare size={10} />{p.comentarios!.length}</span>}
        {(p.checklist?.length || 0) > 0 && <span style={{ fontSize: 10, color: feitos === p.checklist!.length ? 'var(--accent-green)' : 'var(--text-faint)' }}>✓ {feitos}/{p.checklist!.length}</span>}
      </div>
    </div>
  )
}

function useZonaDrop(onDrop: (id: string) => void) {
  const [sobre, setSobre] = useState(false)
  return {
    sobre,
    props: {
      onDragOver: (e: DragEvent) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (!sobre) setSobre(true) },
      onDragLeave: () => setSobre(false),
      onDrop: (e: DragEvent) => { e.preventDefault(); setSobre(false); const id = e.dataTransfer.getData('text/plain'); if (id) onDrop(id) },
    },
  }
}

// ─── Vista: calendário mensal ───────────────────────────────────────────────

function CelulaDia({ data, dia, pubs, hoje, onAbrir, onNova, onMover, mostrarCliente }: {
  data: string; dia: number; pubs: Publicacao[]; hoje: boolean
  onAbrir: (p: Publicacao) => void; onNova: (data: string) => void; onMover: (id: string, data: string) => void; mostrarCliente: boolean
}) {
  const { sobre, props } = useZonaDrop(id => onMover(id, data))
  const fimDeSemana = [0, 6].includes(parseIsoData(data).getDay())
  return (
    <div {...props} className="onda-dia-conteudo" style={{
      minHeight: 104, borderRadius: 8, padding: 5, display: 'flex', flexDirection: 'column', gap: 3,
      backgroundColor: sobre ? 'var(--pill-blue-bg)' : fimDeSemana ? 'var(--bg-input)' : 'var(--bg-card)',
      border: `1px solid ${sobre ? 'var(--brand)' : hoje ? 'var(--brand)' : 'var(--border-subtle)'}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, fontWeight: hoje ? 700 : 400, color: hoje ? 'var(--brand)' : 'var(--text-faint)' }}>{dia}</span>
        <button onClick={() => onNova(data)} className="onda-dia-add" title="Nova publicação neste dia"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-faint)', padding: 0, display: 'flex' }}><Plus size={12} /></button>
      </div>
      {pubs.map(p => <ChipPublicacao key={p.id} p={p} onAbrir={onAbrir} mostrarCliente={mostrarCliente} />)}
    </div>
  )
}

function VistaCalendario({ mes, ano, pubs, onAbrir, onNova, onMover, mostrarCliente, extra }: {
  mes: number; ano: number; pubs: Publicacao[]
  onAbrir: (p: Publicacao) => void; onNova: (data: string) => void; onMover: (id: string, data: string) => void; mostrarCliente: boolean; extra?: React.ReactNode
}) {
  const diasNoMes = new Date(ano, mes, 0).getDate()
  const inicio = (new Date(ano, mes - 1, 1).getDay() + 6) % 7 // segunda = 0
  const celulas: (number | null)[] = [...Array(inicio).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)]
  const hojeStr = isoData(new Date())
  const porDia: Record<string, Publicacao[]> = {}
  pubs.forEach(p => { (porDia[p.data!] ||= []).push(p) })
  Object.values(porDia).forEach(l => l.sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99')))
  const diasSemana = [...DIAS_SEMANA_PT.slice(1), DIAS_SEMANA_PT[0]]

  return (
    <div className="card" style={{ padding: 14, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {STATUS_PUBLICACAO.map(s => (
            <span key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-muted)' }}>
              <span style={{ width: 3, height: 10, borderRadius: 1, backgroundColor: s.cor }} /> {s.label}
            </span>
          ))}
        </div>
        {extra}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 4, minWidth: 700 }}>
          {diasSemana.map(d => <div key={d} style={{ fontSize: 10, color: 'var(--text-faint)', textAlign: 'center', padding: '2px 0', textTransform: 'uppercase' }}>{d}</div>)}
          {celulas.map((dia, i) => {
            if (!dia) return <div key={i} />
            const data = `${ano}-${pad2(mes)}-${pad2(dia)}`
            return <CelulaDia key={i} data={data} dia={dia} pubs={porDia[data] || []} hoje={data === hojeStr} onAbrir={onAbrir} onNova={onNova} onMover={onMover} mostrarCliente={mostrarCliente} />
          })}
        </div>
      </div>
      <div style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 8 }}>Arrasta as publicações entre dias para reagendar. Arrasta para o banco de ideias para tirar a data.</div>
    </div>
  )
}

function PainelIdeias({ ideias, onAbrir, onNova, onSoltar, mostrarCliente }: {
  ideias: Publicacao[]; onAbrir: (p: Publicacao) => void; onNova: () => void; onSoltar: (id: string) => void; mostrarCliente: boolean
}) {
  const { sobre, props } = useZonaDrop(onSoltar)
  return (
    <div {...props} className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6, borderColor: sobre ? 'var(--brand)' : undefined, backgroundColor: sobre ? 'var(--pill-blue-bg)' : undefined, maxHeight: '75vh', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="sec-title" style={{ marginBottom: 0 }}><Lightbulb size={11} /> Banco de ideias</div>
        <button onClick={onNova} className="btn btn-ghost" style={{ padding: '3px 6px' }}><Plus size={11} /></button>
      </div>
      <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>Publicações sem data. Arrasta para um dia do calendário.</div>
      {ideias.length === 0 && <div style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', padding: '14px 0' }}>Sem ideias guardadas</div>}
      {ideias.map(p => <CartaoPublicacao key={p.id} p={p} onAbrir={onAbrir} mostrarCliente={mostrarCliente} compacto />)}
    </div>
  )
}

// ─── Vista: semana ──────────────────────────────────────────────────────────

function ColunaDia({ data, pubs, onAbrir, onNova, onMover, mostrarCliente }: {
  data: string; pubs: Publicacao[]; onAbrir: (p: Publicacao) => void; onNova: (d: string) => void; onMover: (id: string, d: string) => void; mostrarCliente: boolean
}) {
  const { sobre, props } = useZonaDrop(id => onMover(id, data))
  const d = parseIsoData(data)
  const hoje = data === isoData(new Date())
  return (
    <div {...props} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: 6, borderRadius: 10, minHeight: 400, backgroundColor: sobre ? 'var(--pill-blue-bg)' : 'var(--bg-input)', border: `1px solid ${sobre || hoje ? 'var(--brand)' : 'var(--border-subtle)'}` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px' }}>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase' }}>{DIAS_SEMANA_PT[d.getDay()]}</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: hoje ? 'var(--brand)' : 'var(--text-primary)' }}>{d.getDate()}</div>
        </div>
        <button onClick={() => onNova(data)} className="btn btn-ghost" style={{ padding: '3px 6px' }}><Plus size={11} /></button>
      </div>
      {pubs.map(p => <CartaoPublicacao key={p.id} p={p} onAbrir={onAbrir} mostrarCliente={mostrarCliente} />)}
    </div>
  )
}

function VistaSemana({ inicio, pubs, onAbrir, onNova, onMover, mostrarCliente }: {
  inicio: Date; pubs: Publicacao[]; onAbrir: (p: Publicacao) => void; onNova: (d: string) => void; onMover: (id: string, d: string) => void; mostrarCliente: boolean
}) {
  const dias = Array.from({ length: 7 }, (_, i) => isoData(new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i)))
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(150px, 1fr))', gap: 8 }}>
        {dias.map(d => (
          <ColunaDia key={d} data={d} onAbrir={onAbrir} onNova={onNova} onMover={onMover} mostrarCliente={mostrarCliente}
            pubs={pubs.filter(p => p.data === d).sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99'))} />
        ))}
      </div>
    </div>
  )
}

// ─── Vista: lista ───────────────────────────────────────────────────────────

const th: CSSProperties = { fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'left', padding: '8px 10px', fontWeight: 500, borderBottom: '1px solid var(--border-subtle)', whiteSpace: 'nowrap' }
const td: CSSProperties = { fontSize: 12, color: 'var(--text-secondary)', padding: '8px 10px', borderBottom: '1px solid var(--border-subtle)', verticalAlign: 'middle' }

function VistaLista({ pubs, ideias, onAbrir, onStatus, mostrarCliente, selecionados, onAlternarSelecao, onSelecionarTodos }: {
  pubs: Publicacao[]; ideias: Publicacao[]; onAbrir: (p: Publicacao) => void; onStatus: (id: string, s: PublicacaoStatus) => void; mostrarCliente: boolean
  selecionados: Set<string>; onAlternarSelecao: (id: string) => void; onSelecionarTodos: (ids: string[]) => void
}) {
  const grupos: { data: string; itens: Publicacao[] }[] = []
  pubs.forEach(p => {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo?.data === p.data) ultimo.itens.push(p)
    else grupos.push({ data: p.data!, itens: [p] })
  })
  const todosIds = [...pubs, ...ideias].map(p => p.id!)
  const todosSelecionados = todosIds.length > 0 && todosIds.every(id => selecionados.has(id))
  const linha = (p: Publicacao) => {
    const capa = capaPublicacao(p)
    return (
      <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => onAbrir(p)}>
        <td style={{ ...td, width: 30 }} onClick={e => e.stopPropagation()}>
          <input type="checkbox" checked={selecionados.has(p.id!)} onChange={() => onAlternarSelecao(p.id!)} style={{ cursor: 'pointer' }} />
        </td>
        <td style={{ ...td, width: 54 }}>
          <div style={{ width: 40, height: 40, borderRadius: 6, overflow: 'hidden', backgroundColor: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {capa ? <img src={capa} alt="" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : FORMATOS[p.formato]?.icon}
          </div>
        </td>
        <td style={{ ...td, width: 60, color: 'var(--text-faint)' }}><Clock size={10} style={{ verticalAlign: -1 }} /> {p.hora || '—'}</td>
        <td style={td}>
          <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{p.titulo}</div>
          <div style={{ fontSize: 11, color: 'var(--text-faint)', maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.copy || 'Sem copy'}</div>
        </td>
        {mostrarCliente && <td style={td}>{p.clienteNome}</td>}
        <td style={td}>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {p.canais.map(c => <span key={c} className="pill" style={{ backgroundColor: `color-mix(in srgb, ${CANAL_POR_ID[c].cor} 14%, transparent)`, color: CANAL_POR_ID[c].cor }}>{CANAL_POR_ID[c].label}</span>)}
          </div>
        </td>
        <td style={{ ...td, whiteSpace: 'nowrap' }}>{FORMATOS[p.formato]?.icon} {FORMATOS[p.formato]?.label}</td>
        <td style={td}>{p.pilar ? <span className="pill pill-gray">{p.pilar}</span> : '—'}</td>
        <td style={td} onClick={e => e.stopPropagation()}>
          <select className="select" value={p.status} onChange={e => onStatus(p.id!, e.target.value as PublicacaoStatus)}
            style={{ padding: '3px 6px', fontSize: 11, color: STATUS_POR_ID[p.status].cor, width: 150 }}>
            {STATUS_PUBLICACAO.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </td>
      </tr>
    )
  }
  const cabecalho = (
    <tr>
      <th style={th}><input type="checkbox" checked={todosSelecionados} onChange={() => onSelecionarTodos(todosSelecionados ? [] : todosIds)} style={{ cursor: 'pointer' }} /></th>
      <th style={th} /><th style={th}>Hora</th><th style={th}>Publicação</th>{mostrarCliente && <th style={th}>Cliente</th>}
      <th style={th}>Canais</th><th style={th}>Formato</th><th style={th}>Pilar</th><th style={th}>Estado</th>
    </tr>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead>{cabecalho}</thead>
          <tbody>
            {grupos.length === 0 && <tr><td style={{ ...td, textAlign: 'center', color: 'var(--text-faint)', padding: 30 }} colSpan={9}>Sem publicações neste mês</td></tr>}
            {grupos.map(g => (
              <Fragment key={`g-${g.data}`}>
                <tr><td colSpan={9} style={{ ...td, backgroundColor: 'var(--bg-input)', fontSize: 11, fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>{formatarDataCurta(g.data)} <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>· {g.itens.length}</span></td></tr>
                {g.itens.map(linha)}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {ideias.length > 0 && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <div className="sec-title" style={{ padding: '12px 12px 0' }}><Lightbulb size={11} /> Banco de ideias (sem data)</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}><tbody>{ideias.map(linha)}</tbody></table>
        </div>
      )}
    </div>
  )
}

// ─── Vista: por canal ───────────────────────────────────────────────────────

function VistaPorCanal({ pubs, canais, onAbrir, mostrarCliente }: { pubs: Publicacao[]; canais: CanalId[]; onAbrir: (p: Publicacao) => void; mostrarCliente: boolean }) {
  if (!canais.length) return <div className="card" style={{ padding: 30, textAlign: 'center', fontSize: 12, color: 'var(--text-faint)' }}>Sem publicações neste mês</div>
  return (
    <div style={{ display: 'flex', gap: 10, overflowX: 'auto', alignItems: 'flex-start', paddingBottom: 6 }}>
      {canais.map(c => {
        const info = CANAL_POR_ID[c]
        const lista = pubs.filter(p => p.canais.includes(c))
        return (
          <div key={c} style={{ width: 260, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 10, backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderTop: `3px solid ${info.cor}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 4px' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: info.cor }}>{info.label}</span>
              <span className="pill pill-gray">{lista.length}</span>
            </div>
            {lista.length === 0 && <div style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', padding: 14 }}>Nada planeado</div>}
            {lista.map(p => <CartaoPublicacao key={p.id} p={p} onAbrir={onAbrir} mostrarCliente={mostrarCliente} draggable={false} />)}
          </div>
        )
      })}
    </div>
  )
}

// ─── Vista: kanban por estado ───────────────────────────────────────────────

function ColunaEstado({ status, pubs, onAbrir, onStatus, mostrarCliente }: {
  status: typeof STATUS_PUBLICACAO[number]; pubs: Publicacao[]; onAbrir: (p: Publicacao) => void; onStatus: (id: string, s: PublicacaoStatus) => void; mostrarCliente: boolean
}) {
  const { sobre, props } = useZonaDrop(id => onStatus(id, status.id))
  return (
    <div {...props} style={{ width: 240, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: 8, borderRadius: 10, minHeight: 300, backgroundColor: sobre ? 'var(--pill-blue-bg)' : 'var(--bg-input)', border: `1px solid ${sobre ? 'var(--brand)' : 'var(--border-subtle)'}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '2px 4px' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: status.cor }}>● {status.label}</span>
        <span className="pill pill-gray">{pubs.length}</span>
      </div>
      {pubs.map(p => <CartaoPublicacao key={p.id} p={p} onAbrir={onAbrir} mostrarCliente={mostrarCliente} />)}
    </div>
  )
}

function VistaPorEstado({ pubs, onAbrir, onStatus, mostrarCliente }: { pubs: Publicacao[]; onAbrir: (p: Publicacao) => void; onStatus: (id: string, s: PublicacaoStatus) => void; mostrarCliente: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 10, overflowX: 'auto', alignItems: 'flex-start', paddingBottom: 6 }}>
      {STATUS_PUBLICACAO.map(s => <ColunaEstado key={s.id} status={s} pubs={pubs.filter(p => p.status === s.id)} onAbrir={onAbrir} onStatus={onStatus} mostrarCliente={mostrarCliente} />)}
    </div>
  )
}

// ─── Vista: feed (grelha estilo Instagram) ──────────────────────────────────

function VistaFeed({ pubs, clienteSel, canal, onAbrir }: { pubs: Publicacao[]; clienteSel?: Cliente; canal: CanalId; onAbrir: (p: Publicacao) => void }) {
  const [destaque, setDestaque] = useState<Publicacao | null>(null)
  if (!clienteSel) return <div className="card" style={{ padding: 30, textAlign: 'center', fontSize: 12, color: 'var(--text-faint)' }}>Escolhe um cliente para ver a pré-visualização do feed.</div>
  // Feed: publicações deste canal com data, mais recentes primeiro (stories ficam de fora da grelha).
  const lista = pubs.filter(p => p.data && p.canais.includes(canal) && p.formato !== 'story')
    .sort((a, b) => `${b.data}${b.hora || ''}`.localeCompare(`${a.data}${a.hora || ''}`))
  const info = CANAL_POR_ID[canal]
  return (
    <div className="onda-grid-stack" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 520px) minmax(0, 380px)', gap: 20, justifyContent: 'center', alignItems: 'start' }}>
      <div className="card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(45deg,#f09433,#dc2743,#bc1888)', padding: 2 }}>
            <div style={{ width: '100%', height: '100%', borderRadius: '50%', backgroundColor: 'var(--bg-card)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{clienteSel.empresa.slice(0, 2).toUpperCase()}</div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{clienteSel.empresa}</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>Pré-visualização do feed de {info.label} · {lista.length} publicações</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
          {lista.map(p => {
            const capa = capaPublicacao(p)
            const st = STATUS_POR_ID[p.status]
            return (
              <button key={p.id} onClick={() => setDestaque(p)} onDoubleClick={() => onAbrir(p)} title={`${p.titulo} — ${formatarDataCurta(p.data)}`}
                style={{ position: 'relative', aspectRatio: '4 / 5', border: destaque?.id === p.id ? '2px solid var(--brand)' : 'none', padding: 0, cursor: 'pointer', backgroundColor: 'var(--bg-input)', overflow: 'hidden' }}>
                {capa
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={capa} alt="" referrerPolicy="no-referrer" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  : <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', padding: 6, fontSize: 10, color: 'var(--text-muted)', textAlign: 'center', gap: 4 }}><span style={{ fontSize: 18 }}>{FORMATOS[p.formato]?.icon}</span>{p.titulo}</div>}
                <span style={{ position: 'absolute', top: 4, left: 4, fontSize: 9, padding: '1px 5px', borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.6)', color: '#fff' }}>{p.data!.slice(8, 10)}/{p.data!.slice(5, 7)}</span>
                <span style={{ position: 'absolute', bottom: 4, right: 4, width: 8, height: 8, borderRadius: '50%', backgroundColor: st.cor, border: '1px solid #fff' }} title={st.label} />
                {['reel', 'video'].includes(p.formato) && <span style={{ position: 'absolute', top: 4, right: 4, fontSize: 11 }}>🎬</span>}
                {p.formato === 'carrossel' && <span style={{ position: 'absolute', top: 4, right: 4, fontSize: 11 }}>🎠</span>}
              </button>
            )
          })}
          {lista.length === 0 && <div style={{ gridColumn: '1 / -1', padding: 30, textAlign: 'center', fontSize: 12, color: 'var(--text-faint)' }}>Sem publicações agendadas para {info.label}</div>}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 8 }}>Clica para pré-visualizar · duplo clique para editar. Usa o filtro de canal para ver outros feeds.</div>
      </div>
      <div style={{ position: 'sticky', top: 0 }}>
        {destaque ? (
          <>
            <PostMockup key={destaque.id} canal={canal} formato={destaque.formato} clienteNome={clienteSel.empresa} copy={destaque.copyPorCanal?.[canal] || destaque.copy} hashtags={destaque.hashtags} cta={destaque.cta} media={destaque.media} linkDestino={destaque.linkDestino} />
            <button onClick={() => onAbrir(destaque)} className="btn btn-ghost" style={{ marginTop: 10, width: '100%', justifyContent: 'center' }}>Editar publicação</button>
          </>
        ) : <div className="card" style={{ padding: 30, textAlign: 'center', fontSize: 12, color: 'var(--text-faint)' }}>Seleciona uma publicação do feed</div>}
      </div>
    </div>
  )
}

export default function ConteudoPage() {
  return (
    <Suspense fallback={<Carregando />}>
      <ConteudoConteudo />
    </Suspense>
  )
}
