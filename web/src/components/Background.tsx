export default function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050806]" aria-hidden="true">
      <div className="animate-drift absolute -top-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-emerald-500/30 blur-[110px]" />
      <div
        className="animate-drift absolute -right-40 -bottom-40 h-[30rem] w-[30rem] rounded-full bg-lime-400/20 blur-[120px]"
        style={{ animationDelay: '-7s' }}
      />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
        }}
      />
    </div>
  )
}
