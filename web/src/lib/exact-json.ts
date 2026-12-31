type RawJson = { rawJSON?: (text: string) => unknown }
type Reviver = (key: string, value: unknown, context?: { source?: string }) => unknown

const { rawJSON } = JSON as unknown as RawJson
const parse = JSON.parse as (text: string, reviver: Reviver) => unknown

const keepDigits: Reviver = (_key, value, context) => {
  if (typeof value !== 'number' || !context?.source || !rawJSON) return value
  const digits = context.source.replace(/\D/g, '').length
  return digits > 15 || !Number.isFinite(value) ? rawJSON(context.source) : value
}

export const parseExact = (text: string) => parse(text, keepDigits)

export async function fetchExact(request: Request) {
  const response = await globalThis.fetch(request)
  const text = await response.text()
  const headers = new Headers(response.headers)
  headers.set('content-length', String(text.length))
  const copy = new Response(text || null, { status: response.status, headers })
  copy.json = async () => parseExact(text)
  return copy
}
