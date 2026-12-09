import { NextRequest, NextResponse } from 'next/server'
import { getAuth } from 'firebase-admin/auth'
import { getAdminDb } from '@/lib/firebaseAdmin'
import { gerarJsonComGemini } from '@/lib/gemini'

export const maxDuration = 60

async function autorizado(req: NextRequest): Promise<boolean> {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  if (!token) return false
  try {
    getAdminDb() // garante a app Admin inicializada antes de usar getAuth()
    await getAuth().verifyIdToken(token)
    return true
  } catch {
    return false
  }
}

interface PedidoCopy {
  modo: 'copy'
  cliente: string
  titulo: string
  briefing?: string
  canais: string[]
  formato: string
  pilar?: string
  tomDeVoz?: string
  publicoAlvo?: string
  cta?: string
}

interface PedidoIdeias {
  modo: 'ideias'
  cliente: string
  mes: string
  quantidade: number
  canais: string[]
  pilares?: string[]
  tomDeVoz?: string
  publicoAlvo?: string
  contexto?: string
}

const SCHEMA_COPY = {
  type: 'object',
  properties: {
    variacoes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          copy: { type: 'string' },
          hashtags: { type: 'string' },
          cta: { type: 'string' },
        },
        required: ['copy', 'hashtags', 'cta'],
      },
    },
  },
  required: ['variacoes'],
}

const SCHEMA_IDEIAS = {
  type: 'object',
  properties: {
    ideias: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          descricao: { type: 'string' },
          formato: { type: 'string' },
          canal: { type: 'string' },
          pilar: { type: 'string' },
        },
        required: ['titulo', 'descricao', 'formato', 'canal'],
      },
    },
  },
  required: ['ideias'],
}

function limpar(s: unknown, max = 2000): string {
  return typeof s === 'string' ? s.slice(0, max) : ''
}

export async function POST(req: NextRequest) {
  if (!(await autorizado(req))) {
    return NextResponse.json({ ok: false, erro: 'Não autorizado' }, { status: 401 })
  }

  const corpo = await req.json() as PedidoCopy | PedidoIdeias

  try {
    if (corpo.modo === 'copy') {
      const prompt = `És copywriter sénior de uma agência de marketing digital portuguesa (português de Portugal).
Escreve 3 variações de copy para uma publicação de redes sociais.

Cliente: ${limpar(corpo.cliente, 200)}
Título/tema da publicação: ${limpar(corpo.titulo, 300)}
Canais: ${(corpo.canais || []).map(c => limpar(c, 40)).join(', ')}
Formato: ${limpar(corpo.formato, 40)}
${corpo.pilar ? `Pilar de conteúdo: ${limpar(corpo.pilar, 200)}` : ''}
${corpo.tomDeVoz ? `Tom de voz: ${limpar(corpo.tomDeVoz, 500)}` : ''}
${corpo.publicoAlvo ? `Público-alvo: ${limpar(corpo.publicoAlvo, 500)}` : ''}
${corpo.cta ? `CTA pretendido: ${limpar(corpo.cta, 200)}` : ''}
${corpo.briefing ? `Notas/briefing: ${limpar(corpo.briefing, 1500)}` : ''}

Regras: copy pronta a publicar, com quebras de linha, gancho forte na primeira linha, emojis com moderação,
adaptada ao(s) canal(is) indicados. As hashtags vão separadas no campo "hashtags" (5 a 12, separadas por espaço).
O campo "cta" é uma frase curta de chamada à acção. Cada variação deve ter uma abordagem diferente.`
      const r = await gerarJsonComGemini<{ variacoes: { copy: string; hashtags: string; cta: string }[] }>(prompt, SCHEMA_COPY, 0.8)
      return NextResponse.json({ ok: true, ...r })
    }

    if (corpo.modo === 'ideias') {
      const quantidade = Math.min(Math.max(Number(corpo.quantidade) || 8, 1), 30)
      const prompt = `És estratega de conteúdo de uma agência de marketing digital portuguesa (português de Portugal).
Propõe ${quantidade} ideias de publicações para o calendário editorial de ${limpar(corpo.mes, 40)}.

Cliente: ${limpar(corpo.cliente, 200)}
Canais disponíveis (usa exactamente estes ids no campo "canal"): ${(corpo.canais || []).map(c => limpar(c, 40)).join(', ')}
Formatos possíveis (usa exactamente estes ids no campo "formato"): post, carrossel, reel, story, video, short, artigo, email, novidade, oferta, evento, pin, thread
${corpo.pilares?.length ? `Pilares de conteúdo (usa-os no campo "pilar"): ${corpo.pilares.map(p => limpar(p, 80)).join(', ')}` : ''}
${corpo.tomDeVoz ? `Tom de voz: ${limpar(corpo.tomDeVoz, 500)}` : ''}
${corpo.publicoAlvo ? `Público-alvo: ${limpar(corpo.publicoAlvo, 500)}` : ''}
${corpo.contexto ? `Contexto adicional: ${limpar(corpo.contexto, 1500)}` : ''}

Considera datas comemorativas e sazonalidade desse mês em Portugal. Varia formatos e pilares.
"titulo" é curto (máx. 70 caracteres); "descricao" explica a ideia em 1-2 frases.`
      const r = await gerarJsonComGemini<{ ideias: { titulo: string; descricao: string; formato: string; canal: string; pilar?: string }[] }>(prompt, SCHEMA_IDEIAS, 0.9)
      return NextResponse.json({ ok: true, ...r })
    }

    return NextResponse.json({ ok: false, erro: 'modo inválido' }, { status: 400 })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ ok: false, erro: e instanceof Error ? e.message : 'Erro ao gerar' }, { status: 500 })
  }
}
