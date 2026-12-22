// Same mark as public/favicon.svg, without its tile
export default function Logo({ size = 22, isDancing = false }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="3 3 26 26"
      className="shrink-0"
    >
      <path
        className="fill-logo"
        d="M12.89 5.63C10.13 6.26 7.6 8.07 6.08 10.59C4.56 13.11 4.09 16.31 4.87 19.26C5.65 22.21 7.68 24.88 10.44 26.44C13.2 27.99 16.65 28.41 19.8 27.49C22.95 26.57 25.75 24.31 27.35 21.31A1.4 1.4 0 0 0 24.92 19.92C23.51 22.17 21.26 23.67 18.94 24.16C16.62 24.64 14.28 24.12 12.56 22.95C10.84 21.78 9.76 19.99 9.47 18.22C9.18 16.45 9.66 14.72 10.57 13.52C11.48 12.32 12.8 11.64 14.01 11.52A3 3 0 0 0 12.89 5.63Z"
      />
      <circle
        className={`fill-marker ${isDancing ? "motion-safe:animate-dance" : ""}`}
        cx="21.6"
        cy="9"
        r="3.2"
      />
    </svg>
  );
}
