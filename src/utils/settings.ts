export const DEFAULT_API = 'http://localhost:8000'
export const DEFAULT_MODEL = 'voxelcraft-v0.1-alpha'

export function normalizeApiUrl(input: string) {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw new Error('URL inválida. Use /api http://localhost:8000 ou um endereço HTTPS.')
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use uma URL HTTP ou HTTPS sem credenciais, parâmetros ou fragmentos.')
  }
  return url.href.replace(/\/+$/, '')
}

export function validateModel(input: string) {
  if (!/^[\w][\w./:+-]{0,127}$/.test(input)) {
    throw new Error('Identificador inválido. Exemplo: /model voxelcraft-v0.1-alpha')
  }
  return input
}

export function loadSetting(key: 'api' | 'model') {
  try {
    const value = localStorage.getItem(`voxelcraft.${key}`)
    if (value) return key === 'api' ? normalizeApiUrl(value) : validateModel(value)
  } catch {
    // Uma preferência inválida ou o armazenamento bloqueado não impedem o uso do terminal.
  }
  return key === 'api' ? DEFAULT_API : DEFAULT_MODEL
}

export function saveSetting(key: 'api' | 'model', value: string) {
  try {
    localStorage.setItem(`voxelcraft.${key}`, value)
    return true
  } catch {
    return false
  }
}
