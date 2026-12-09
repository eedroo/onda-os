'use client'

import { useState } from 'react'
import { ExternalLink, FolderOpen, Link2, Film, ImageOff } from 'lucide-react'
import {
  extrairDriveId, driveThumbnail, driveEmbedFicheiro, driveEmbedPasta,
  youtubeEmbed, youtubeThumbnail, type MediaItem,
} from '@/lib/conteudo'

// Miniatura compacta (cartões, grelha). Não carrega iframes.
export function MediaThumb({ item, style }: { item: MediaItem; style?: React.CSSProperties }) {
  const [erro, setErro] = useState(false)
  const base: React.CSSProperties = {
    width: '100%', height: '100%', objectFit: 'cover', display: 'block',
    backgroundColor: 'var(--bg-input)', ...style,
  }
  let src: string | null = null
  if (item.tipo === 'imagem') src = item.url
  if (item.tipo === 'drive_ficheiro') {
    const d = extrairDriveId(item.url)
    if (d) src = driveThumbnail(d.id, 600)
  }
  if (item.tipo === 'youtube') src = youtubeThumbnail(item.url)

  if (src && !erro) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={item.label || ''} style={base} onError={() => setErro(true)} referrerPolicy="no-referrer" loading="lazy" />
  }
  const Icone = item.tipo === 'drive_pasta' ? FolderOpen : item.tipo === 'video' ? Film : erro ? ImageOff : Link2
  return (
    <div style={{ ...base, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-faint)' }}>
      <Icone size={18} />
    </div>
  )
}

// Pré-visualização completa (editor, página de aprovação).
export function MediaPreview({ item, altura = 260 }: { item: MediaItem; altura?: number }) {
  const [erro, setErro] = useState(false)
  const caixa: React.CSSProperties = {
    width: '100%', height: altura, borderRadius: 8, overflow: 'hidden',
    border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-input)',
  }
  const drive = extrairDriveId(item.url)

  let conteudo: React.ReactNode
  if (item.tipo === 'imagem') {
    // eslint-disable-next-line @next/next/no-img-element
    conteudo = erro ? <Falha url={item.url} /> : <img src={item.url} alt={item.label || ''} onError={() => setErro(true)} style={{ width: '100%', height: '100%', objectFit: 'contain' }} referrerPolicy="no-referrer" />
  } else if (item.tipo === 'video') {
    conteudo = <video src={item.url} controls style={{ width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000' }} />
  } else if (item.tipo === 'youtube') {
    const embed = youtubeEmbed(item.url)
    conteudo = embed ? <iframe src={embed} style={{ width: '100%', height: '100%', border: 0 }} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> : <Falha url={item.url} />
  } else if (item.tipo === 'drive_ficheiro' && drive) {
    conteudo = <iframe src={driveEmbedFicheiro(drive.id)} style={{ width: '100%', height: '100%', border: 0 }} allow="autoplay" allowFullScreen />
  } else if (item.tipo === 'drive_pasta' && drive) {
    conteudo = <iframe src={driveEmbedPasta(drive.id)} style={{ width: '100%', height: '100%', border: 0, backgroundColor: '#fff' }} />
  } else {
    conteudo = <Falha url={item.url} />
  }

  return (
    <div>
      <div style={caixa}>{conteudo}</div>
      <a href={item.url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 10, color: 'var(--text-faint)', textDecoration: 'none' }}>
        <ExternalLink size={10} /> {item.label || abreviarUrl(item.url)}
      </a>
    </div>
  )
}

function Falha({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, height: '100%', color: 'var(--text-muted)', fontSize: 12, textDecoration: 'none', padding: 12, textAlign: 'center' }}>
      <Link2 size={20} />
      Sem pré-visualização — abrir link
      <span style={{ fontSize: 10, color: 'var(--text-faint)', wordBreak: 'break-all' }}>{abreviarUrl(url)}</span>
    </a>
  )
}

export function abreviarUrl(url: string): string {
  try {
    const u = new URL(url)
    const caminho = u.pathname.length > 24 ? `${u.pathname.slice(0, 24)}…` : u.pathname
    return `${u.hostname.replace(/^www\./, '')}${caminho}`
  } catch {
    return url.slice(0, 40)
  }
}

export const MEDIA_TIPO_LABEL: Record<MediaItem['tipo'], string> = {
  imagem: 'Imagem', video: 'Vídeo', drive_ficheiro: 'Drive · ficheiro',
  drive_pasta: 'Drive · pasta', youtube: 'YouTube', link: 'Link',
}
