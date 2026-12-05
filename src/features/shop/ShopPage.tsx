export type RankTier =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'emerald'
  | 'diamond'
  | 'master'
  | 'challenger'

export function LolHonorBanner({
  fullName,
  isManager,
}: {
  fullName?: string | null
  rankTier?: string | null
  isManager?: boolean | null
}) {
  const baseName = fullName?.trim() || 'Nhân viên'
  const displayName = isManager ? `Manager - ${baseName}` : baseName
  const initials =
    baseName
      .split(' ')
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'AU'

  return (
    <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-900 px-3.5 py-2 text-white">
      <div className="grid size-9 place-items-center rounded-full bg-slate-700 text-xs font-bold text-white">
        {initials}
      </div>
      <div className="text-left">
        <div className="text-sm font-bold">{displayName}</div>
        {isManager && <div className="text-[10px] font-semibold text-amber-400">MANAGER</div>}
      </div>
    </div>
  )
}

export function ShopPage() {
  return null
}