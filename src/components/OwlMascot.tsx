interface OwlMascotProps {
  mood?: 'happy' | 'cheer' | 'sad' | 'study';
  size?: number;
  className?: string;
}

export function OwlMascot({ mood = 'happy', size = 64, className = '' }: OwlMascotProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={className}
      aria-hidden="true"
    >
      {/* Body */}
      <ellipse cx="60" cy="68" rx="42" ry="38" fill="#58CC02" />
      <ellipse cx="60" cy="63" rx="38" ry="33" fill="#77DD18" />
      <ellipse cx="60" cy="79" rx="26" ry="19" fill="#FFFFFF" opacity="0.28" />
      {/* Tufts */}
      <path d="M27 42 L20 22 L43 32 Z" fill="#58CC02" />
      <path d="M93 42 L100 22 L77 32 Z" fill="#58CC02" />
      {/* Graduation cap for study/cheer */}
      {(mood === 'study' || mood === 'cheer') && (
        <g>
          <path d="M26 29 L60 14 L94 29 L60 43 Z" fill="#1CB0F6" />
          <path d="M84 32 L84 48" stroke="#FFC800" strokeWidth="4" strokeLinecap="round" />
          <circle cx="84" cy="50" r="4" fill="#FFC800" />
        </g>
      )}
      {/* Wings */}
      {mood === 'cheer' ? (
        <>
          <ellipse cx="18" cy="54" rx="10" ry="19" transform="rotate(-35 18 54)" fill="#46A302" />
          <ellipse cx="102" cy="54" rx="10" ry="19" transform="rotate(35 102 54)" fill="#46A302" />
        </>
      ) : (
        <>
          <ellipse cx="20" cy="70" rx="9" ry="18" transform="rotate(14 20 70)" fill="#46A302" />
          <ellipse cx="100" cy="70" rx="9" ry="18" transform="rotate(-14 100 70)" fill="#46A302" />
        </>
      )}
      {/* Eyes */}
      <circle cx="44" cy="54" r="14" fill="#FFFFFF" />
      <circle cx="76" cy="54" r="14" fill="#FFFFFF" />
      {mood === 'cheer' ? (
        <>
          <path d="M36 55 Q44 45 52 55" stroke="#3C3C3C" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          <path d="M68 55 Q76 45 84 55" stroke="#3C3C3C" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        </>
      ) : mood === 'sad' ? (
        <>
          <circle cx="45" cy="57" r="6.5" fill="#3C3C3C" />
          <circle cx="75" cy="57" r="6.5" fill="#3C3C3C" />
          <path d="M34 45 L50 49" stroke="#3C3C3C" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M86 45 L70 49" stroke="#3C3C3C" strokeWidth="3.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="46" cy="54" r="7" fill="#3C3C3C" />
          <circle cx="74" cy="54" r="7" fill="#3C3C3C" />
          <circle cx="43.5" cy="51.5" r="2.6" fill="#FFFFFF" />
          <circle cx="71.5" cy="51.5" r="2.6" fill="#FFFFFF" />
        </>
      )}
      {/* Beak */}
      <path d="M52 64 L68 64 L60 76 Z" fill="#FFC800" />
      {/* Feet */}
      <ellipse cx="46" cy="105" rx="9" ry="5" fill="#FF9600" />
      <ellipse cx="74" cy="105" rx="9" ry="5" fill="#FF9600" />
    </svg>
  );
}
