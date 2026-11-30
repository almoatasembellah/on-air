/** On Air mark: a plane inside a radar ring, with a slowly turning sweep. */
export default function Logo({ size = 28, className = '' }) {
    return (
        <svg className={`od-logo ${className}`} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <circle cx="16" cy="16" r="14" fill="none" stroke="#2fd38a" strokeWidth="1.6" opacity=".55" />
            <circle cx="16" cy="16" r="8.5" fill="none" stroke="#2fd38a" strokeWidth="1.2" opacity=".35" />
            <path className="sweep" d="M16 16 L16 2 A14 14 0 0 1 28.1 9 Z" fill="#5df0a8" opacity=".22" />
            <path
                transform="translate(16 16.5) rotate(30) scale(.36)"
                d="M0,-30 C4,-30 5,-24 5,-18 L5,-6 L30,8 L30,14 L5,6 L5,20 L13,27 L13,31 L0,27 L-13,31 L-13,27 L-5,20 L-5,6 L-30,14 L-30,8 L-5,-6 L-5,-18 C-5,-24 -4,-30 0,-30 Z"
                fill="#5df0a8"
            />
            <circle className="blip" cx="25.3" cy="6.6" r="1.7" fill="#5df0a8" />
        </svg>
    );
}
