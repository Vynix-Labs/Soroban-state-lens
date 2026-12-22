import { useEffect, useState } from 'react'
import { decodeScVal } from '../../lib/decoder'
import { formatStorageKeyPreview } from '../../lib/format/formatStorageKeyPreview'
import { resolveContractDataLedgerKey } from '../../lib/validation/resolveLedgerKey'

export function FootprintKeyPreview({ keyPath }: { keyPath: string }) {
  const [preview, setPreview] = useState<{ key: string; text: string } | null>(null)
  useEffect(() => {
    const resolved = resolveContractDataLedgerKey(keyPath)
    if (!resolved.ok) return
    let active = true
    void decodeScVal(resolved.storageKeyXdr).then((node) => {
      if (active) setPreview({ key: keyPath, text: formatStorageKeyPreview(node) })
    }).catch(() => {})
    return () => { active = false }
  }, [keyPath])
  return <div>
    {preview?.key === keyPath && <div>{preview.text}</div>}
    <div className="text-sm font-mono text-white truncate" title={keyPath}>{keyPath}</div>
  </div>
}
