// 모든 페이지에서 공통으로 쓰는 배경 장식용 이모지.
// 화면 전체에 고정 배치되고 클릭에 영향을 주지 않으며(-z-10), 내용 뒤에 깔립니다.
const ITEMS = [
  { emoji: '⭐', className: 'top-6 left-6 text-3xl' },
  { emoji: '🎈', className: 'top-10 right-10 text-3xl' },
  { emoji: '🐰', className: 'bottom-16 left-10 text-3xl' },
  { emoji: '🐻', className: 'bottom-10 right-16 text-4xl' },
  { emoji: '✨', className: 'top-1/3 left-4 text-2xl' },
  { emoji: '🎉', className: 'top-1/4 right-6 text-2xl' },
  { emoji: '🌈', className: 'bottom-1/3 left-1/4 text-3xl' },
  { emoji: '🐥', className: 'bottom-1/4 right-1/4 text-2xl' },
  { emoji: '🦄', className: 'top-1/2 right-8 text-3xl' },
  { emoji: '🍭', className: 'top-2/3 left-8 text-2xl' },
  { emoji: '🐶', className: 'top-1/2 left-1/3 text-2xl' },
  { emoji: '🌟', className: 'bottom-6 left-1/2 text-2xl' },
  { emoji: '🎀', className: 'top-8 left-1/2 text-2xl' },
  { emoji: '🧸', className: 'bottom-1/2 right-4 text-3xl' },
]

export default function EmojiBackground() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none" aria-hidden="true">
      {ITEMS.map((it, i) => (
        <span key={i} className={`absolute select-none opacity-70 ${it.className}`}>
          {it.emoji}
        </span>
      ))}
    </div>
  )
}
