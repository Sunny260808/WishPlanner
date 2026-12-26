// Entry point of the import: text of a file in, accounts out. Everything is parsed in the browser; nothing is sent anywhere.
import { isRecord } from './common'
import { isPaimonMoe, parsePaimonMoe } from './paimonmoe'
import { ImportError, type ParsedFile } from './types'
import { isUigf, parseUigf } from './uigf'

export const MAX_FILE_BYTES = 40 * 1024 * 1024

const FORMATS_HELP = 'Formats acceptés : un export UIGF (.json) ou le fichier d’export de paimon.moe.'

export function parseHistoryText(text: string): ParsedFile {
  let root: unknown
  try {
    root = JSON.parse(text.replace(/^﻿/, ''))
  } catch {
    throw new ImportError(`Ce fichier n’est pas un JSON lisible. ${FORMATS_HELP}`)
  }
  if (!isRecord(root)) throw new ImportError(`Le fichier n’a pas la forme attendue. ${FORMATS_HELP}`)

  if (isUigf(root)) return parseUigf(root)
  if (isPaimonMoe(root)) return parsePaimonMoe(root)
  if (root.format === 'GOOD') {
    throw new ImportError('Ce fichier vient de Genshin Optimizer : c’est ta collection, pas un historique. Dépose-le dans « Ma collection », plus bas.')
  }

  // Only key names are reported, never values: a file we do not understand may still hold private data.
  const keys = Object.keys(root)
    .slice(0, 12)
    .map((key) => key.slice(0, 40))
  throw new ImportError(`Format non reconnu. ${FORMATS_HELP}`, keys.length > 0 ? `Clés trouvées : ${keys.join(', ')}` : undefined)
}
