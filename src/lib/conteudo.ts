import {
  collection, doc, addDoc, updateDoc, deleteDoc, getDoc, setDoc,
  getDocs, serverTimestamp, Timestamp, writeBatch, deleteField,
} from 'firebase/firestore'
import { db } from './firebase'

// ─── Conteúdo / Calendário editorial ────────────────────────────────────────
// Planeamento mensal das publicações de cada cliente: canais, formatos,
// datas, copy, media (links do Google Drive, imagens, vídeos) e um fluxo de
// aprovação com o cliente através de um link público.

export type CanalId =
  | 'instagram' | 'facebook' | 'linkedin' | 'tiktok' | 'google_business'
  | 'youtube' | 'blog' | 'newsletter' | 'pinterest' | 'x'

export interface CanalInfo {
  id: CanalId
  label: string
  cor: string
  limiteCopy?: number // nº de caracteres recomendado/máximo da plataforma
  formatos: FormatoId[]
}

export type FormatoId =
  | 'post' | 'carrossel' | 'reel' | 'story' | 'video' | 'short'
  | 'artigo' | 'email' | 'novidade' | 'oferta' | 'evento' | 'pin' | 'thread'

export const FORMATOS: Record<FormatoId, { label: string; icon: string; proporcao: string }> = {
  post:      { label: 'Post',            icon: '🖼️', proporcao: '4 / 5' },
  carrossel: { label: 'Carrossel',       icon: '🎠', proporcao: '4 / 5' },
  reel:      { label: 'Reel',            icon: '🎬', proporcao: '9 / 16' },
  story:     { label: 'Story',           icon: '⏱️', proporcao: '9 / 16' },
  video:     { label: 'Vídeo',           icon: '📹', proporcao: '16 / 9' },
  short:     { label: 'Short',           icon: '📱', proporcao: '9 / 16' },
  artigo:    { label: 'Artigo',          icon: '✍️', proporcao: '16 / 9' },
  email:     { label: 'Email',           icon: '✉️', proporcao: '16 / 9' },
  novidade:  { label: 'Novidade',        icon: '📢', proporcao: '4 / 3' },
  oferta:    { label: 'Oferta',          icon: '🏷️', proporcao: '4 / 3' },
  evento:    { label: 'Evento',          icon: '📅', proporcao: '4 / 3' },
  pin:       { label: 'Pin',             icon: '📌', proporcao: '2 / 3' },
  thread:    { label: 'Thread',          icon: '🧵', proporcao: '16 / 9' },
}

export const CANAIS: CanalInfo[] = [
  { id: 'instagram',       label: 'Instagram',       cor: '#E1306C', limiteCopy: 2200,  formatos: ['post', 'carrossel', 'reel', 'story'] },
  { id: 'facebook',        label: 'Facebook',        cor: '#1877F2', limiteCopy: 63206, formatos: ['post', 'carrossel', 'reel', 'story', 'video', 'evento'] },
  { id: 'linkedin',        label: 'LinkedIn',        cor: '#0A66C2', limiteCopy: 3000,  formatos: ['post', 'carrossel', 'video', 'artigo'] },
  { id: 'tiktok',          label: 'TikTok',          cor: '#111111', limiteCopy: 2200,  formatos: ['video', 'story', 'carrossel'] },
  { id: 'google_business', label: 'Google Business', cor: '#34A853', limiteCopy: 1500,  formatos: ['novidade', 'oferta', 'evento'] },
  { id: 'youtube',         label: 'YouTube',         cor: '#FF0000', limiteCopy: 5000,  formatos: ['video', 'short'] },
  { id: 'blog',            label: 'Blog',            cor: '#7C3AED',                    formatos: ['artigo'] },
  { id: 'newsletter',      label: 'Newsletter',      cor: '#D97706',                    formatos: ['email'] },
  { id: 'pinterest',       label: 'Pinterest',       cor: '#BD081C', limiteCopy: 500,   formatos: ['pin', 'video'] },
  { id: 'x',               label: 'X / Twitter',     cor: '#4B5563', limiteCopy: 280,   formatos: ['post', 'thread', 'video'] },
]

export const CANAL_POR_ID: Record<CanalId, CanalInfo> =
  Object.fromEntries(CANAIS.map(c => [c.id, c])) as Record<CanalId, CanalInfo>

export type PublicacaoStatus =
  | 'IDEIA' | 'RASCUNHO' | 'EM_PRODUCAO' | 'REVISAO_INTERNA'
  | 'APROVACAO_CLIENTE' | 'ALTERACOES' | 'APROVADO' | 'AGENDADO' | 'PUBLICADO'

export const STATUS_PUBLICACAO: { id: PublicacaoStatus; label: string; cor: string }[] = [
  { id: 'IDEIA',             label: 'Ideia',               cor: 'var(--text-faint)' },
  { id: 'RASCUNHO',          label: 'Rascunho',            cor: 'var(--text-muted)' },
  { id: 'EM_PRODUCAO',       label: 'Em produção',         cor: 'var(--accent-blue)' },
  { id: 'REVISAO_INTERNA',   label: 'Revisão interna',     cor: 'var(--accent-teal)' },
  { id: 'APROVACAO_CLIENTE', label: 'Aprovação cliente',   cor: 'var(--accent-purple)' },
  { id: 'ALTERACOES',        label: 'Alterações pedidas',  cor: 'var(--accent-red)' },
  { id: 'APROVADO',          label: 'Aprovado',            cor: 'var(--accent-amber)' },
  { id: 'AGENDADO',          label: 'Agendado',            cor: 'var(--brand)' },
  { id: 'PUBLICADO',         label: 'Publicado',           cor: 'var(--accent-green)' },
]

export const STATUS_POR_ID: Record<PublicacaoStatus, { id: PublicacaoStatus; label: string; cor: string }> =
  Object.fromEntries(STATUS_PUBLICACAO.map(s => [s.id, s])) as Record<PublicacaoStatus, { id: PublicacaoStatus; label: string; cor: string }>

export type MediaTipo = 'imagem' | 'video' | 'drive_ficheiro' | 'drive_pasta' | 'youtube' | 'link'

export interface MediaItem {
  id: string
  tipo: MediaTipo
  url: string
  label?: string
}

export interface ComentarioPublicacao {
  id: string
  autor: string
  texto: string
  origem: 'equipa' | 'cliente'
  data: string // ISO
}

export interface ChecklistItem { id: string; texto: string; feito: boolean }

export interface Publicacao {
  id?: string
  clienteId: string
  clienteNome: string
  titulo: string
  copy?: string
  // Copy específica por canal — quando vazia, usa-se `copy`.
  copyPorCanal?: Partial<Record<CanalId, string>>
  canais: CanalId[]
  formato: FormatoId
  status: PublicacaoStatus
  data?: string  // YYYY-MM-DD — sem data = banco de ideias
  hora?: string  // HH:MM
  hashtags?: string
  cta?: string
  linkDestino?: string
  pilar?: string
  campanha?: string
  responsavel?: string
  media?: MediaItem[]
  driveUrl?: string   // pasta/ficheiro "mestre" desta publicação no Drive
  notasInternas?: string
  checklist?: ChecklistItem[]
  comentarios?: ComentarioPublicacao[]
  linkPublicado?: string
  createdAt?: Timestamp
  updatedAt?: Timestamp
}

// Configuração do plano de conteúdo de um cliente (doc id = clienteId).
export interface MetaCanal { canal: CanalId; quantidade: number }
export interface PlanoConteudo {
  clienteId: string
  metas: MetaCanal[]           // nº de publicações/mês por canal
  pilares: string[]            // pilares/temas de conteúdo
  hashtagsPadrao?: string
  tomDeVoz?: string
  publicoAlvo?: string
  notas?: string
  checklistPadrao?: string[]   // itens aplicados a cada nova publicação
  updatedAt?: Timestamp
}

export const CHECKLIST_PADRAO = [
  'Copy revista',
  'Design/vídeo final no Drive',
  'Hashtags e CTA definidos',
  'Aprovado pelo cliente',
  'Agendado na plataforma',
]

// ─── Helpers de media / Google Drive ────────────────────────────────────────

export function gerarId(prefixo = 'id'): string {
  return `${prefixo}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// Extrai o ID de um link do Google Drive/Docs. Suporta:
//   drive.google.com/file/d/ID/view, drive.google.com/open?id=ID,
//   drive.google.com/uc?id=ID, drive.google.com/drive/folders/ID,
//   docs.google.com/{document|presentation|spreadsheets}/d/ID
export function extrairDriveId(url: string): { id: string; pasta: boolean } | null {
  try {
    const u = new URL(url.trim())
    if (!/(^|\.)google\.com$/.test(u.hostname)) return null
    const pasta = u.pathname.match(/\/folders\/([a-zA-Z0-9_-]{10,})/)
    if (pasta) return { id: pasta[1], pasta: true }
    const ficheiro = u.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/)
    if (ficheiro) return { id: ficheiro[1], pasta: false }
    const q = u.searchParams.get('id')
    if (q && /^[a-zA-Z0-9_-]{10,}$/.test(q)) return { id: q, pasta: false }
    return null
  } catch {
    return null
  }
}

function extrairYoutubeId(url: string): string | null {
  try {
    const u = new URL(url.trim())
    if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null
    if (u.hostname.endsWith('youtube.com')) {
      if (u.searchParams.get('v')) return u.searchParams.get('v')
      const m = u.pathname.match(/\/(shorts|embed)\/([a-zA-Z0-9_-]+)/)
      if (m) return m[2]
    }
    return null
  } catch {
    return null
  }
}

// Classifica um link colado pelo utilizador para escolher a melhor preview.
export function detetarMedia(url: string): MediaTipo {
  const limpo = url.trim()
  const drive = extrairDriveId(limpo)
  if (drive) return drive.pasta ? 'drive_pasta' : 'drive_ficheiro'
  if (extrairYoutubeId(limpo)) return 'youtube'
  const semQuery = limpo.split('?')[0].toLowerCase()
  if (/\.(png|jpe?g|gif|webp|avif|svg)$/.test(semQuery)) return 'imagem'
  if (/\.(mp4|webm|mov|m4v)$/.test(semQuery)) return 'video'
  return 'link'
}

// URLs de pré-visualização. Os ficheiros do Drive têm de estar partilhados
// como "Qualquer pessoa com o link" para as previews funcionarem.
export function driveThumbnail(id: string, largura = 800): string {
  return `https://drive.google.com/thumbnail?id=${id}&sz=w${largura}`
}
export function driveEmbedFicheiro(id: string): string {
  return `https://drive.google.com/file/d/${id}/preview`
}
export function driveEmbedPasta(id: string): string {
  return `https://drive.google.com/embeddedfolderview?id=${id}#grid`
}
export function youtubeEmbed(url: string): string | null {
  const id = extrairYoutubeId(url)
  return id ? `https://www.youtube.com/embed/${id}` : null
}
export function youtubeThumbnail(url: string): string | null {
  const id = extrairYoutubeId(url)
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null
}

// Primeira imagem "mostrável" de uma publicação (para cartões/feed).
export function capaPublicacao(p: Publicacao): string | null {
  for (const m of p.media || []) {
    if (m.tipo === 'imagem') return m.url
    if (m.tipo === 'drive_ficheiro') {
      const d = extrairDriveId(m.url)
      if (d) return driveThumbnail(d.id, 600)
    }
    if (m.tipo === 'youtube') return youtubeThumbnail(m.url)
  }
  return null
}

export function copyDoCanal(p: Publicacao, canal: CanalId): string {
  return p.copyPorCanal?.[canal]?.trim() ? p.copyPorCanal[canal]! : (p.copy || '')
}

// ─── Serviços ───────────────────────────────────────────────────────────────

export const publicacoesService = {
  async getAll(): Promise<Publicacao[]> {
    const snap = await getDocs(collection(db, 'publicacoes'))
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Publicacao))
  },
  async getById(id: string): Promise<Publicacao | null> {
    const snap = await getDoc(doc(db, 'publicacoes', id))
    return snap.exists() ? { id: snap.id, ...snap.data() } as Publicacao : null
  },
  async create(data: Omit<Publicacao, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const ref = await addDoc(collection(db, 'publicacoes'), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    return ref.id
  },
  async update(id: string, data: Partial<Publicacao>): Promise<void> {
    const { id: _ignorado, createdAt: _c, ...resto } = data
    // Campos explicitamente a undefined (ex: tirar a data) são apagados —
    // com ignoreUndefinedProperties seriam simplesmente ignorados.
    const campos: Record<string, unknown> = { updatedAt: serverTimestamp() }
    Object.entries(resto).forEach(([k, v]) => { if (k !== 'updatedAt') campos[k] = v === undefined ? deleteField() : v })
    await updateDoc(doc(db, 'publicacoes', id), campos)
  },
  async delete(id: string): Promise<void> {
    await deleteDoc(doc(db, 'publicacoes', id))
  },
  // Cria várias publicações de uma vez (ex: duplicar o mês anterior).
  async criarVarias(lista: Omit<Publicacao, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<void> {
    for (let i = 0; i < lista.length; i += 400) {
      const batch = writeBatch(db)
      lista.slice(i, i + 400).forEach(p => {
        batch.set(doc(collection(db, 'publicacoes')), { ...p, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      })
      await batch.commit()
    }
  },
  async atualizarStatusVarias(ids: string[], status: PublicacaoStatus): Promise<void> {
    const batch = writeBatch(db)
    ids.forEach(id => batch.update(doc(db, 'publicacoes', id), { status, updatedAt: serverTimestamp() }))
    await batch.commit()
  },
}

export const planosConteudoService = {
  async getAll(): Promise<PlanoConteudo[]> {
    const snap = await getDocs(collection(db, 'planosConteudo'))
    return snap.docs.map(d => ({ clienteId: d.id, ...d.data() } as PlanoConteudo))
  },
  async get(clienteId: string): Promise<PlanoConteudo | null> {
    const snap = await getDoc(doc(db, 'planosConteudo', clienteId))
    return snap.exists() ? { clienteId: snap.id, ...snap.data() } as PlanoConteudo : null
  },
  async set(plano: PlanoConteudo): Promise<void> {
    const { clienteId, ...resto } = plano
    await setDoc(doc(db, 'planosConteudo', clienteId), { ...resto, updatedAt: serverTimestamp() })
  },
}

// ─── Aprovação pelo cliente (link público) ──────────────────────────────────
// Tal como nos briefings, o ID do documento É o token do link público e as
// publicações são gravadas em snapshot dentro do link — o visitante anónimo
// só precisa de ler/actualizar ESTE documento, nunca a colecção `publicacoes`.

export interface PublicacaoSnapshot {
  id: string
  titulo: string
  copy?: string
  canais: CanalId[]
  formato: FormatoId
  data?: string
  hora?: string
  hashtags?: string
  cta?: string
  media?: MediaItem[]
}

export type DecisaoCliente = 'APROVADO' | 'ALTERACOES'

export interface RespostaAprovacao {
  decisao: DecisaoCliente
  comentario?: string
  data: string // ISO
  sincronizado?: boolean
}

export interface AprovacaoLink {
  id?: string
  clienteId: string
  clienteNome: string
  mes: number
  ano: number
  mensagem?: string
  publicacoes: PublicacaoSnapshot[]
  respostas: Record<string, RespostaAprovacao>
  status: 'PENDENTE' | 'RESPONDIDO'
  createdAt?: Timestamp
}

function gerarToken(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`
}

export function snapshotPublicacao(p: Publicacao): PublicacaoSnapshot {
  return {
    id: p.id!, titulo: p.titulo, copy: p.copy, canais: p.canais, formato: p.formato,
    data: p.data, hora: p.hora, hashtags: p.hashtags, cta: p.cta, media: p.media,
  }
}

export const aprovacoesService = {
  async criar(data: Omit<AprovacaoLink, 'id' | 'status' | 'respostas' | 'createdAt'>): Promise<string> {
    const token = gerarToken()
    await setDoc(doc(db, 'aprovacoesConteudo', token), {
      ...JSON.parse(JSON.stringify(data)), // remove undefined dos snapshots
      respostas: {}, status: 'PENDENTE', createdAt: serverTimestamp(),
    })
    return token
  },
  async getByToken(token: string): Promise<AprovacaoLink | null> {
    const snap = await getDoc(doc(db, 'aprovacoesConteudo', token))
    return snap.exists() ? { id: snap.id, ...snap.data() } as AprovacaoLink : null
  },
  async getAll(): Promise<AprovacaoLink[]> {
    const snap = await getDocs(collection(db, 'aprovacoesConteudo'))
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as AprovacaoLink))
  },
  // Usado pela página pública: grava a decisão do cliente para uma publicação.
  async responder(token: string, publicacaoId: string, resposta: Omit<RespostaAprovacao, 'sincronizado'>): Promise<void> {
    await updateDoc(doc(db, 'aprovacoesConteudo', token), {
      [`respostas.${publicacaoId}`]: { ...resposta, sincronizado: false },
    })
  },
  async concluir(token: string): Promise<void> {
    await updateDoc(doc(db, 'aprovacoesConteudo', token), { status: 'RESPONDIDO' })
  },
  async apagar(token: string): Promise<void> {
    await deleteDoc(doc(db, 'aprovacoesConteudo', token))
  },
  // Aplica às publicações as respostas do cliente ainda não sincronizadas:
  // muda o status (APROVADO / ALTERACOES) e acrescenta o comentário.
  // Devolve o nº de publicações actualizadas.
  async sincronizar(links: AprovacaoLink[], publicacoes: Publicacao[]): Promise<number> {
    let total = 0
    const porId = new Map(publicacoes.map(p => [p.id, p]))
    for (const link of links) {
      const pendentes = Object.entries(link.respostas || {}).filter(([, r]) => !r.sincronizado)
      if (!pendentes.length) continue
      const batch = writeBatch(db)
      const marcar: Record<string, unknown> = {}
      for (const [pubId, r] of pendentes) {
        marcar[`respostas.${pubId}.sincronizado`] = true
        const pub = porId.get(pubId)
        if (!pub) continue
        const comentarios = [...(pub.comentarios || [])]
        if (r.comentario?.trim()) {
          comentarios.push({ id: gerarId('c'), autor: link.clienteNome, texto: r.comentario.trim(), origem: 'cliente', data: r.data })
        }
        const status: PublicacaoStatus = r.decisao === 'APROVADO' ? 'APROVADO' : 'ALTERACOES'
        batch.update(doc(db, 'publicacoes', pubId), { status, comentarios, updatedAt: serverTimestamp() })
        pub.status = status
        pub.comentarios = comentarios
        total++
      }
      batch.update(doc(db, 'aprovacoesConteudo', link.id!), marcar)
      await batch.commit()
    }
    return total
  },
}

// ─── Utilitários de datas ───────────────────────────────────────────────────
export const MESES_PT = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const DIAS_SEMANA_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function pad2(n: number): string { return String(n).padStart(2, '0') }
export function isoData(d: Date): string { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` }
export function parseIsoData(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function formatarDataCurta(s?: string): string {
  if (!s) return 'Sem data'
  const d = parseIsoData(s)
  return d.toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: 'short' }).replace(/\./g, '')
}

// Desloca uma data ISO N meses mantendo o dia (limitado ao último dia do mês).
export function deslocarMeses(s: string, meses: number): string {
  const d = parseIsoData(s)
  const alvoMes = d.getMonth() + meses
  const ultimoDia = new Date(d.getFullYear(), alvoMes + 1, 0).getDate()
  return isoData(new Date(d.getFullYear(), alvoMes, Math.min(d.getDate(), ultimoDia)))
}
