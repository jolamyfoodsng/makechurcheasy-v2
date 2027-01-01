/** Shape outlines that the icon set does not have. */
export const maxPoints = 12;
const svg = { width: 18, height: 18, viewBox: "0 0 18 18", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const, "aria-hidden": true };
export const TriangleIcon = () => <svg {...svg}><path d="M9 3 16 15H2Z" /></svg>;
export const LineIcon = () => <svg {...svg}><path d="M2 9H16" /></svg>;
export const AngledIcon = () => <svg {...svg} width={26} height={26}><path d="M6 4H17L12 14H1Z" /></svg>;
export const CustomShapeIcon = () => <svg {...svg} width={26} height={26}><path d="M3 13C3 7 7 4 9 4s6 3 6 9" /><circle cx="3" cy="13" r="1.6" /><circle cx="9" cy="4" r="1.6" /><circle cx="15" cy="13" r="1.6" /></svg>;
export const LoopIcon = () => <svg {...svg} width={16} height={16}><path d="M9 9C7 6 5.6 5.5 4.5 5.5a3.5 3.5 0 0 0 0 7C5.6 12.5 7 12 9 9s3.4-3.5 4.5-3.5a3.5 3.5 0 0 1 0 7C12.4 12.5 11 12 9 9Z" /></svg>;
export const FadeIcon = () => <svg {...svg} width={24} height={24}><circle cx="6.5" cy="9" r="4.5" opacity="0.45" /><circle cx="11.5" cy="9" r="4.5" fill="currentColor" /></svg>;
