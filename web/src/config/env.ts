// Sem valor padrão: um endereço fixo faria o front de uma cópia conversar com a API de outra.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} não definida. Suba o front com ./balcao subir.`)
  return value
}

export const API_URL = required('VITE_API_URL', import.meta.env.VITE_API_URL)
