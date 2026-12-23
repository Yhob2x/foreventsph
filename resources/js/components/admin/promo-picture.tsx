import { useEffect, useState } from 'react'

/** Shows a picture that came through the API and has no address of its own. */
export function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const next = URL.createObjectURL(blob)
    // The object URL is an outside resource: made and revoked here, so its state is set here too.
    // oxlint-disable-next-line react/set-state-in-effect
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return url && <img src={url} alt={alt} className={className} />
}
