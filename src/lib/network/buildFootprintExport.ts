export function buildFootprintExport(
  contractId: string,
  functionName: string,
  networkId: string,
  ledger: number | null,
  keys: ReadonlyArray<{ keyPath: string; type: string }>,
) {
  return {
    contractId,
    functionName,
    networkId,
    ...(ledger === null ? {} : { ledger }),
    readOnly: keys
      .filter((key) => key.type === 'Read-only')
      .map((key) => key.keyPath),
    readWrite: keys
      .filter((key) => key.type === 'Read-write')
      .map((key) => key.keyPath),
  }
}
