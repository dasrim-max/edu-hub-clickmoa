import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

// 외부 API 없이 브라우저에서 직접 QR코드 이미지를 생성합니다.
export default function QrCode({ value, size = 140, className = '' }) {
  const [dataUrl, setDataUrl] = useState(null)

  useEffect(() => {
    let cancelled = false
    if (!value) {
      setDataUrl(null)
      return
    }
    QRCode.toDataURL(value, { width: size, margin: 1 })
      .then((url) => {
        if (!cancelled) setDataUrl(url)
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null)
      })
    return () => {
      cancelled = true
    }
  }, [value, size])

  if (!dataUrl) {
    return (
      <div
        className={`bg-canvas border border-line rounded-lg flex items-center justify-center text-xs text-ink/30 ${className}`}
        style={{ width: size, height: size }}
      >
        QR 생성 중...
      </div>
    )
  }

  return <img src={dataUrl} alt="참여용 QR코드" width={size} height={size} className={className} />
}
