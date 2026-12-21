/** Ilustração própria da agente comunitária (SVG inline, sem licença externa). */
export function AgentAvatar({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Agente comunitária" className="rounded-full">
      <circle cx="32" cy="32" r="32" fill="#ccfbf1" />
      <path d="M10 64c2-14 12-20 22-20s20 6 22 20z" fill="#0f766e" />
      <path d="M26 46c2 4 10 4 12 0l-2-4H28z" fill="#e8b48d" />
      <ellipse cx="32" cy="28" rx="11" ry="12.5" fill="#f1c6a3" />
      <path d="M20 27c0-10 7-15 13-15s12 5 12 14c-3-5-8-8-13-8s-9 3-12 9z" fill="#3b2a20" />
      <circle cx="27.5" cy="28.5" r="1.4" fill="#3b2a20" />
      <circle cx="36.5" cy="28.5" r="1.4" fill="#3b2a20" />
      <path d="M28 34c2.5 2.5 5.5 2.5 8 0" stroke="#9a4a3a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M32 51v6M29 54h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
