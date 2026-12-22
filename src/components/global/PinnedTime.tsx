export function PinnedTime({ timestamp }: { timestamp: number }) {
  const date = new Date(timestamp)
  if (!Number.isFinite(date.getTime())) return <span>Unknown time</span>
  return <time dateTime={date.toISOString()}>{date.toLocaleString()}</time>
}
