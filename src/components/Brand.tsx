export function Brand() {
  return (
    <span className="brand">
      <span className="brandMark" aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 40 40" fill="none">
          <path
            d="M9 4.75h22A4.25 4.25 0 0 1 35.25 9v22A4.25 4.25 0 0 1 31 35.25H9A4.25 4.25 0 0 1 4.75 31V9A4.25 4.25 0 0 1 9 4.75Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeDasharray="3.6 3.2"
          />
          <path d="M13 20h14M20 13v14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="20" cy="20" r="2.6" fill="currentColor" />
          <path d="M27.5 29.5c2.6-2.2 2.6-5.6 0-7.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
        </svg>
      </span>
      <span>
        <span className="brandName">StitchStock</span>
        <span className="brandSub">Weekly stock triage</span>
      </span>
    </span>
  );
}
