// Avatar on a soft halo of the member's own accent, so each card is
// recognisable by colour before the name is read.
export function CrewAvatar({ src, accent, className }: { src: string; accent: string; className: string }) {
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full ${className}`}
      style={{ background: `radial-gradient(closest-side, ${accent}33, transparent)` }}
    >
      <img src={src} alt="" loading="lazy" className="h-[82%] w-[82%] object-contain" />
    </div>
  )
}
