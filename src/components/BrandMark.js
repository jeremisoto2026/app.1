import React from "react";

// Same drawing as public/jjxcapital-mark.svg; colors follow the active theme.
const BrandMark = () => (
  <svg className="jjx-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <rect className="jjx-mark-tile" width="64" height="64" rx="14" />
    <path className="jjx-mark-x" d="M15.64 14.14L26.45 14.14L32.68 22.44L27.28 29.65ZM41.61 34.35L53.24 49.86L42.43 49.86L36.21 41.56Z" />
    <path className="jjx-mark-j" d="M42.43 14.14H53.24L29.87 45.31A11.37 11.37 0 0 1 9.39 38.49H18.04A2.73 2.73 0 0 0 22.95 40.12Z" />
  </svg>
);

export default BrandMark;
