import type { Cliente } from './db'
import {
  CANAIS, FORMATOS, STATUS_PUBLICACAO, detetarMedia, gerarId, pad2,
  type Publicacao, type CanalId, type FormatoId, type PublicacaoStatus, type MediaItem,
} from './conteudo'

// ─── Importação de CSV para o calendário editorial ──────────────────────────
// Espelha as colunas da exportação (Data;Hora;Cliente;Título;Canais;Formato;
// Estado;Pilar;Campanha;Copy;Hashtags;CTA;Link destino;Media;Drive), mas é
// tolerante a variações — o ficheiro normalmente vem de fora (ex: um plano
// feito com o ChatGPT), não necessariamente gerado por nós.

export interface LinhaImportada {
  linha: number // nº da linha no ficheiro (1 = primeira linha de dados, sem contar cabeçalho)
  publicacao: Omit<Publicacao, 'id' | 'createdAt' | 'updatedAt'> | null
  avisos: string[]
}

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

// Parser de CSV num único passe (suporta campos entre aspas com quebras de
// linha e aspas escapadas como "") — separador (";" ou ",") detectado a
// partir da primeira linha.
export function parseCSV(texto: string): string[][] {
  const limpo = texto.replace(/^﻿/, '')
  const primeiraLinha = limpo.split(/\r\n|\r|\n/)[0] || ''
  const delimitador = (primeiraLinha.match(/;/g) || []).length >= (primeiraLinha.match(/,/g) || []).length ? ';' : ','

  const linhas: string[][] = []
  let linhaAtual: string[] = []
  let campo = ''
  let dentroAspas = false

  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i]
    if (dentroAspas) {
      if (c === '"') {
        if (limpo[i + 1] === '"') { campo += '"'; i++ }
        else dentroAspas = false
      } else {
        campo += c
      }
    } else if (c === '"') {
      dentroAspas = true
    } else if (c === delimitador) {
      linhaAtual.push(campo); campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpo[i + 1] === '\n') i++
      linhaAtual.push(campo); campo = ''
      linhas.push(linhaAtual); linhaAtual = []
    } else {
      campo += c
    }
  }
  if (campo !== '' || linhaAtual.length) { linhaAtual.push(campo); linhas.push(linhaAtual) }

  return linhas.filter(l => l.some(f => f.trim() !== ''))
}

// Nome da coluna (normalizado) → campo interno.
const MAPA_CABECALHOS: Record<string, string> = {
  data: 'data', date: 'data',
  hora: 'hora', time: 'hora', horario: 'hora',
  cliente: 'cliente', client: 'cliente', empresa: 'cliente',
  titulo: 'titulo', title: 'titulo',
  canais: 'canais', canal: 'canais', channel: 'canais', channels: 'canais', plataforma: 'canais', plataformas: 'canais', rede: 'canais', redes: 'canais',
  formato: 'formato', format: 'formato', tipo: 'formato',
  estado: 'status', status: 'status',
  pilar: 'pilar', tema: 'pilar', pillar: 'pilar',
  campanha: 'campanha', campaign: 'campanha',
  copy: 'copy', texto: 'copy', legenda: 'copy', caption: 'copy', descricao: 'copy', conteudo: 'copy',
  hashtags: 'hashtags', tags: 'hashtags',
  cta: 'cta',
  'link destino': 'linkDestino', linkdestino: 'linkDestino', link: 'linkDestino', url: 'linkDestino',
  media: 'media', imagens: 'media', imagem: 'media', 'media/imagens': 'media',
  drive: 'driveUrl', 'drive url': 'driveUrl', 'pasta drive': 'driveUrl',
}

function mapearCabecalhos(cabecalho: string[]): Record<string, number> {
  const mapa: Record<string, number> = {}
  cabecalho.forEach((nome, i) => {
    const campo = MAPA_CABECALHOS[normalizar(nome)]
    if (campo && mapa[campo] === undefined) mapa[campo] = i
  })
  return mapa
}

function resolverCliente(nome: string, clientes: Cliente[]): Cliente | undefined {
  const alvo = normalizar(nome)
  if (!alvo) return undefined
  return clientes.find(c => normalizar(c.empresa) === alvo)
    || clientes.find(c => normalizar(c.empresa).includes(alvo) || alvo.includes(normalizar(c.empresa)))
}

function resolverCanais(texto: string): { canais: CanalId[]; naoReconhecidos: string[] } {
  const naoReconhecidos: string[] = []
  if (!texto?.trim()) return { canais: [], naoReconhecidos }
  const partes = texto.split(/[,;/&]| e /i).map(p => p.trim()).filter(Boolean)
  const canais: CanalId[] = []
  for (const parte of partes) {
    const alvo = normalizar(parte)
    const canal = CANAIS.find(c => normalizar(c.label) === alvo || c.id === alvo)
      || CANAIS.find(c => normalizar(c.label).includes(alvo) || alvo.includes(normalizar(c.label)))
    if (canal) { if (!canais.includes(canal.id)) canais.push(canal.id) }
    else naoReconhecidos.push(parte)
  }
  return { canais, naoReconhecidos }
}

function resolverFormato(texto: string): FormatoId | null {
  if (!texto?.trim()) return null
  const alvo = normalizar(texto).replace(/s$/, '')
  const entradas = Object.entries(FORMATOS) as [FormatoId, { label: string }][]
  const match = entradas.find(([id, info]) => normalizar(info.label).replace(/s$/, '') === alvo || id === alvo)
  return match ? match[0] : null
}

function resolverStatus(texto: string): PublicacaoStatus | null {
  if (!texto?.trim()) return null
  const alvo = normalizar(texto)
  const match = STATUS_PUBLICACAO.find(s => normalizar(s.label) === alvo || normalizar(s.id) === alvo)
  return match ? match.id : null
}

// Aceita YYYY-MM-DD directamente, ou DD/MM/YYYY (convenção pt-PT, usada no
// resto da app) com "/", "-" ou "." como separador.
function resolverData(texto: string): string | undefined {
  const t = (texto || '').trim()
  if (!t) return undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t
  const m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/)
  if (m) return `${m[3]}-${pad2(Number(m[2]))}-${pad2(Number(m[1]))}`
  return undefined
}

function resolverHora(texto: string): string | undefined {
  const t = (texto || '').trim()
  return /^\d{1,2}:\d{2}$/.test(t) ? t.padStart(5, '0') : undefined
}

function resolverMedia(texto: string): MediaItem[] {
  if (!texto?.trim()) return []
  return texto.trim().split(/\s+/).filter(Boolean).map(url => ({ id: gerarId('media'), tipo: detetarMedia(url), url }))
}

export function prepararImportacaoCSV(texto: string, clientes: Cliente[], clienteIdPreferido?: string): LinhaImportada[] {
  const linhas = parseCSV(texto)
  if (linhas.length < 2) return []

  const mapa = mapearCabecalhos(linhas[0])
  const campo = (linha: string[], nome: string) => (mapa[nome] !== undefined ? linha[mapa[nome]] : undefined) || ''

  const clientePreferido = clienteIdPreferido ? clientes.find(c => c.id === clienteIdPreferido) : undefined

  return linhas.slice(1).map((linha, i) => {
    const avisos: string[] = []
    const titulo = campo(linha, 'titulo').trim()
    if (!titulo) { avisos.push('sem título'); return { linha: i + 1, publicacao: null, avisos } }

    const nomeCliente = campo(linha, 'cliente').trim()
    const cliente = nomeCliente ? resolverCliente(nomeCliente, clientes) : clientePreferido
    if (!cliente) {
      avisos.push(nomeCliente ? `cliente "${nomeCliente}" não encontrado` : 'sem cliente (e nenhum cliente seleccionado por omissão)')
      return { linha: i + 1, publicacao: null, avisos }
    }

    const { canais, naoReconhecidos } = resolverCanais(campo(linha, 'canais'))
    if (naoReconhecidos.length) avisos.push(`canais não reconhecidos: ${naoReconhecidos.join(', ')}`)

    const formato = resolverFormato(campo(linha, 'formato'))
    if (campo(linha, 'formato') && !formato) avisos.push(`formato "${campo(linha, 'formato')}" não reconhecido — usado "Post"`)

    const status = resolverStatus(campo(linha, 'status'))
    if (campo(linha, 'status') && !status) avisos.push(`estado "${campo(linha, 'status')}" não reconhecido — usado "Ideia"`)

    const dataTexto = campo(linha, 'data')
    const data = resolverData(dataTexto)
    if (dataTexto && !data) avisos.push(`data "${dataTexto}" não reconhecida — ficou sem data (banco de ideias)`)

    const publicacao: Omit<Publicacao, 'id' | 'createdAt' | 'updatedAt'> = {
      clienteId: cliente.id!,
      clienteNome: cliente.empresa,
      titulo,
      canais,
      formato: formato || 'post',
      status: status || 'IDEIA',
      data,
      hora: resolverHora(campo(linha, 'hora')),
      hashtags: campo(linha, 'hashtags').trim() || undefined,
      cta: campo(linha, 'cta').trim() || undefined,
      linkDestino: campo(linha, 'linkDestino').trim() || undefined,
      pilar: campo(linha, 'pilar').trim() || undefined,
      campanha: campo(linha, 'campanha').trim() || undefined,
      copy: campo(linha, 'copy').trim() || undefined,
      media: resolverMedia(campo(linha, 'media')),
      driveUrl: campo(linha, 'driveUrl').trim() || undefined,
    }

    return { linha: i + 1, publicacao, avisos }
  })
}
