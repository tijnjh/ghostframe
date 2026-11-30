import { net } from 'electron'
import type { FigmaNodeRef } from '../shared/figma-url'

/** The Figma images API accepts scales from 0.01 to 4. */
export function clampRenderScale(scale: unknown): number {
  return typeof scale === 'number' && Number.isFinite(scale) ? Math.min(4, Math.max(1, scale)) : 2
}

interface ImagesResponse {
  err?: string | null
  message?: string
  images?: Record<string, string | null>
}

/** Asks the Figma REST API to render a single node to PNG and returns the (temporary) image URL. */
export async function renderFrame(ref: FigmaNodeRef, token: string, scale: number): Promise<string> {
  const endpoint = new URL(`https://api.figma.com/v1/images/${encodeURIComponent(ref.fileKey)}`)
  endpoint.searchParams.set('ids', ref.nodeId)
  endpoint.searchParams.set('format', 'png')
  endpoint.searchParams.set('scale', String(scale))

  const res = await net.fetch(endpoint.toString(), { headers: { 'X-Figma-Token': token } })
  const body = (await res.json().catch(() => ({}))) as ImagesResponse
  if (!res.ok || body.err) {
    if (res.status === 403) throw new Error('Figma rejected the token (invalid, expired, or no access to this file)')
    if (res.status === 404) throw new Error('File not found — check the link and that the token can access it')
    throw new Error(body.err || body.message || `Figma API returned HTTP ${res.status}`)
  }
  const url = body.images?.[ref.nodeId]
  if (!url) throw new Error('Frame not found — check the node-id in the link')
  return url
}
