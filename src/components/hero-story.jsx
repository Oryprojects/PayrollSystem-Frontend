/**
 * HeroStory — the pay-month told as a looping scene:
 * an employee walks into the office, works while the calendar
 * counts 1 → 31, salary lands with a notification, the payslip
 * beams out of the monitor like a projection, and the employee
 * celebrates. Pure SVG + CSS keyframes on one shared 14s clock,
 * so every actor stays in sync and the loop never drifts.
 *
 * Rule for limbs: the static position lives on an OUTER <g transform=...>,
 * the animation class lives on an INNER <g>. CSS transforms replace SVG
 * attribute transforms on the same node — mixing them tears the body apart.
 */

const CYCLE = "14s";

// Calendar slices: days 1–30 flash between 16.5% (the moment the employee
// sits down and starts working) and 55% of the cycle.
const DAY_START = 16.5;
const DAY_END = 55;
const DAY_SLICE = (DAY_END - DAY_START) / 30;

const dayKeyframes = Array.from({ length: 30 }, (_, i) => {
    const n = i + 1;
    const s = (DAY_START + i * DAY_SLICE).toFixed(2);
    const e = (DAY_START + (i + 1) * DAY_SLICE).toFixed(2);
    return `
.hs-day-${n}{opacity:0;animation:hsDay${n} ${CYCLE} linear infinite}
@keyframes hsDay${n}{0%,${s}%{opacity:0}${(+s + 0.05).toFixed(2)}%,${e}%{opacity:1}${(+e + 0.05).toFixed(2)}%,100%{opacity:0}}`;
}).join("");

const css = `
/* limbs pivot at their own joint, not the viewBox */
.hs-limb{transform-box:fill-box}

/* ── Phase 1 · walk to the office (0–14%) ─────────────────── */
.hs-walker{animation:hsWalk ${CYCLE} linear infinite}
@keyframes hsWalk{
  0%{transform:translateX(0);opacity:1}
  13%{transform:translateX(196px);opacity:1}
  14.5%{transform:translateX(196px);opacity:0}
  100%{transform:translateX(196px);opacity:0}
}
.hs-leg-a{transform-origin:50% 0%;animation:hsStep .5s ease-in-out infinite alternate}
.hs-leg-b{transform-origin:50% 0%;animation:hsStep .5s ease-in-out infinite alternate-reverse}
@keyframes hsStep{from{transform:rotate(-20deg)}to{transform:rotate(20deg)}}
.hs-arm-a{transform-origin:50% 0%;animation:hsSwing .5s ease-in-out infinite alternate-reverse}
.hs-arm-b{transform-origin:50% 0%;animation:hsSwing .5s ease-in-out infinite alternate}
@keyframes hsSwing{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}

/* glass doors slide open as the employee steps in, then close behind them */
.hs-door-l{transform-box:fill-box;transform-origin:100% 50%;animation:hsDoorL ${CYCLE} linear infinite}
.hs-door-r{transform-box:fill-box;transform-origin:0% 50%;animation:hsDoorR ${CYCLE} linear infinite}
@keyframes hsDoorL{
  0%,9%{transform:translateX(0);opacity:.5}
  12%,16%{transform:translateX(-18px);opacity:1}
  19%,100%{transform:translateX(0);opacity:.5}
}
@keyframes hsDoorR{
  0%,9%{transform:translateX(0);opacity:.5}
  12%,16%{transform:translateX(18px);opacity:1}
  19%,100%{transform:translateX(0);opacity:.5}
}

/* lit windows breathe all day */
.hs-window{animation:hsFlicker 3.4s ease-in-out infinite alternate}
.hs-window-2{animation-delay:1.4s}
@keyframes hsFlicker{from{opacity:.35}to{opacity:.7}}

/* ── Phase 2 · at the desk (15.5–64%) ─────────────────────── */
.hs-seated{opacity:0;animation:hsSeated ${CYCLE} linear infinite}
@keyframes hsSeated{0%,15%{opacity:0}16.5%,63%{opacity:1}64.5%,100%{opacity:0}}
.hs-typing{animation:hsType .55s ease-in-out infinite alternate}
@keyframes hsType{from{transform:translateY(0)}to{transform:translateY(3px)}}
.hs-screen{animation:hsScreen 2.2s ease-in-out infinite alternate}
@keyframes hsScreen{from{opacity:.75}to{opacity:1}}
.hs-bar{transform-box:fill-box;transform-origin:50% 100%;animation:hsBars 1.1s ease-in-out infinite alternate}
.hs-bar-2{animation-delay:.35s}
.hs-bar-3{animation-delay:.7s}
@keyframes hsBars{from{transform:scaleY(.45)}to{transform:scaleY(1)}}

/* day 31 pops and holds through the celebration and the payslip */
.hs-day-31{opacity:0;transform-origin:466px 168px;animation:hsDay31 ${CYCLE} linear infinite}
@keyframes hsDay31{
  0%,55%{opacity:0;transform:scale(.6)}
  56.5%{opacity:1;transform:scale(1.25)}
  58%,98%{opacity:1;transform:scale(1)}
  99%,100%{opacity:0;transform:scale(.6)}
}

/* ── Phase 3 · salary credited notification (58–65%) ──────── */
.hs-toast{opacity:0;transform-origin:390px 212px;animation:hsToast ${CYCLE} linear infinite}
@keyframes hsToast{
  0%,57.5%{opacity:0;transform:scale(.6) translateY(10px)}
  59%{opacity:1;transform:scale(1.06) translateY(0)}
  60%,63%{opacity:1;transform:scale(1) translateY(0)}
  65%,100%{opacity:0;transform:scale(.9) translateY(-8px)}
}
.hs-tap{opacity:0;transform-origin:452px 212px;animation:hsTap ${CYCLE} linear infinite}
@keyframes hsTap{
  0%,60%{opacity:0;transform:scale(.2)}
  61.5%{opacity:.9;transform:scale(.6)}
  63%,100%{opacity:0;transform:scale(1.6)}
}

/* ── Phase 4 · the moment they start celebrating (66–98%) ─── */
.hs-dancer{opacity:0;animation:hsDancer ${CYCLE} linear infinite}
@keyframes hsDancer{0%,65%{opacity:0}66.5%,97%{opacity:1}98.5%,100%{opacity:0}}
.hs-bounce{animation:hsBounce .45s ease-in-out infinite alternate}
@keyframes hsBounce{from{transform:translateY(0)}to{transform:translateY(-10px)}}
.hs-cheer-a{transform-origin:50% 100%;animation:hsCheer .45s ease-in-out infinite alternate}
.hs-cheer-b{transform-origin:50% 100%;animation:hsCheer .45s ease-in-out infinite alternate-reverse}
@keyframes hsCheer{from{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
.hs-confetti{opacity:0;animation:hsConfetti ${CYCLE} linear infinite}
@keyframes hsConfetti{
  0%,66%{opacity:0;transform:translateY(0) rotate(0deg)}
  68%{opacity:1}
  75%{opacity:0;transform:translateY(-54px) rotate(140deg)}
  100%{opacity:0;transform:translateY(-54px) rotate(140deg)}
}
.hs-confetti-2{animation-delay:.5s}
.hs-confetti-3{animation-delay:1s}
.hs-confetti-4{animation-delay:1.5s}
.hs-confetti-5{animation-delay:2s}
.hs-confetti-6{animation-delay:2.5s}

/* ── Phase 5 · payslip starts printing the instant they celebrate (67–98%) ─── */
.hs-beam{opacity:0;animation:hsBeam ${CYCLE} linear infinite}
@keyframes hsBeam{0%,66%{opacity:0}68%,96%{opacity:1}99%,100%{opacity:0}}
.hs-payslip{opacity:0;transform-origin:118px 32px;animation:hsPayslip ${CYCLE} linear infinite}
@keyframes hsPayslip{
  0%,66%{opacity:0;transform:scale(.92) translateY(-8px)}
  68%{opacity:1;transform:scale(1.03) translateY(0)}
  70%,96%{opacity:1;transform:scale(1) translateY(0)}
  99%,100%{opacity:0;transform:scale(.92) translateY(-8px)}
}
/* the slip itself "prints" top-to-bottom via a growing clip */
.hs-payslip-reveal{animation:hsReveal ${CYCLE} linear infinite}
@keyframes hsReveal{0%,65.5%{height:0}70%,100%{height:158px}}
/* one glossy sweep across the paper once it's fully printed */
.hs-shine{opacity:0;animation:hsShine ${CYCLE} linear infinite}
@keyframes hsShine{
  0%{opacity:0;x:-40px}
  70%{opacity:0;x:-40px}
  72%{opacity:.5;x:40px}
  78%{opacity:0;x:210px}
  100%{opacity:0;x:210px}
}
.hs-float{animation:hsFloat 3s ease-in-out infinite alternate}
@keyframes hsFloat{from{transform:translateY(0)}to{transform:translateY(-6px)}}

${dayKeyframes}

@media (prefers-reduced-motion:reduce){
  .hs-scene *{animation:none!important}
  .hs-payslip,.hs-beam,.hs-day-31,.hs-seated{opacity:1}
}
`;

const SKIN = "#F1BE8B";
const HAIR = "#1F2937";
const SHIRT = "#3AA0E8";
const SHIRT_DARK = "#2F8AD0";
const SLEEVE_FAR = "#2678B8";
const TROUSER = "#24487F";
const TROUSER_DARK = "#1B3866";
const SHOE = "#E8F1FB";

/**
 * A dressed employee, feet at (0,0), ~100px tall.
 * Head → neck → shirt torso → trouser waist → legs with shoes.
 * Limb animation classes go on inner groups; position stays on outer groups.
 */
function Person({ legA = "", legB = "", armA = "", armB = "", briefcase = false, arms = true, face = "side" }) {
    return (
        <g>
            {/* ground shadow */}
            <ellipse cx="0" cy="2" rx="18" ry="4" fill="rgba(0,0,0,0.35)" />

            {/* far leg */}
            <g transform="translate(-4.5 -32)">
                <g className={`hs-limb ${legB}`}>
                    <rect x="-4.25" y="-2" width="8.5" height="31" rx="4.25" fill={TROUSER_DARK} />
                    <ellipse cx="1.5" cy="30" rx="6.5" ry="3.5" fill="#C9D9EE" />
                </g>
            </g>
            {/* near leg */}
            <g transform="translate(4.5 -32)">
                <g className={`hs-limb ${legA}`}>
                    <rect x="-4.25" y="-2" width="8.5" height="31" rx="4.25" fill={TROUSER} />
                    <ellipse cx="1.5" cy="30" rx="6.5" ry="3.5" fill={SHOE} />
                </g>
            </g>

            {/* trouser waist — joins torso to legs */}
            <rect x="-10" y="-42" width="20" height="13" rx="5" fill={TROUSER} />
            {/* belt */}
            <rect x="-10" y="-43" width="20" height="4" rx="2" fill="#12294F" />

            {/* far arm (behind torso) */}
            {arms && (
                <g transform="translate(-11 -66)">
                    <g className={`hs-limb ${armB}`}>
                        <rect x="-3.5" y="-2" width="7" height="27" rx="3.5" fill={SLEEVE_FAR} />
                        <circle cx="0" cy="27" r="4.2" fill={SKIN} />
                    </g>
                </g>
            )}

            {/* shirt torso */}
            <rect x="-13" y="-74" width="26" height="38" rx="10" fill={SHIRT} />
            {/* collar */}
            <path d="M -6 -74 L 0 -66 L 6 -74 Z" fill="#FFFFFF" opacity="0.85" />
            {/* shirt shading */}
            <rect x="4" y="-74" width="9" height="38" rx="4.5" fill={SHIRT_DARK} opacity="0.5" />

            {/* near arm (+ optional briefcase in hand) */}
            {arms && (
                <g transform="translate(11 -66)">
                    <g className={`hs-limb ${armA}`}>
                        <rect x="-3.5" y="-2" width="7" height="27" rx="3.5" fill={SHIRT_DARK} />
                        <circle cx="0" cy="27" r="4.2" fill={SKIN} />
                        {briefcase && (
                            <g transform="translate(0 30)">
                                <rect x="-3" y="-1" width="6" height="5" rx="2" fill="#B87413" />
                                <rect x="-11" y="3" width="22" height="15" rx="3" fill="#F5A623" />
                                <rect x="-11" y="9" width="22" height="2.5" fill="#ED7B2F" />
                            </g>
                        )}
                    </g>
                </g>
            )}

            {/* neck */}
            <rect x="-3.5" y="-81" width="7" height="9" rx="2.5" fill={SKIN} />

            {/* head */}
            <g transform="translate(0 -91)">
                <circle cx="0" cy="0" r="11.5" fill={SKIN} />
                {/* hair */}
                <path d="M -11.5 -1.5 A 11.5 11.5 0 0 1 11.5 -1.5 L 9 -1.5 A 9 8.5 0 0 0 -9 -1.5 Z" fill={HAIR} />
                <path d="M -11.5 -1.5 A 11.5 11.5 0 0 1 -4 -10.8 L -4 -4 A 8 8 0 0 0 -9 -1.5 Z" fill={HAIR} />
                {/* face */}
                {face === "front" ? (
                    <>
                        <circle cx="-4" cy="0" r="1.4" fill={HAIR} />
                        <circle cx="4" cy="0" r="1.4" fill={HAIR} />
                        <path d="M -3.5 5 Q 0 8 3.5 5" stroke={HAIR} strokeWidth="1.4" strokeLinecap="round" fill="none" />
                    </>
                ) : (
                    <>
                        <circle cx="6" cy="-0.5" r="1.4" fill={HAIR} />
                        <path d="M 4.5 5 Q 7 6.5 9 4.5" stroke={HAIR} strokeWidth="1.4" strokeLinecap="round" fill="none" />
                    </>
                )}
            </g>
        </g>
    );
}

export default function HeroStory() {
    return (
        <div className="relative w-full max-w-xl select-none" aria-hidden>
            <style>{css}</style>
            <svg
                viewBox="0 0 520 440"
                className="hs-scene w-full h-auto"
                fill="none"
                fontFamily="Inter, system-ui, sans-serif"
            >
                <defs>
                    <linearGradient id="hsFacade" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#1B3866" />
                        <stop offset="1" stopColor="#0F2447" />
                    </linearGradient>
                    <linearGradient id="hsSign" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#F5A623" />
                        <stop offset="1" stopColor="#ED7B2F" />
                    </linearGradient>
                    <linearGradient id="hsScreenGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#1B6FC2" />
                        <stop offset="1" stopColor="#0E3A6E" />
                    </linearGradient>
                    <linearGradient id="hsGlass" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#3AA0E8" stopOpacity="0.5" />
                        <stop offset="1" stopColor="#3AA0E8" stopOpacity="0.15" />
                    </linearGradient>
                    <linearGradient id="hsBeamGrad" x1="0" y1="1" x2="0" y2="0">
                        <stop offset="0" stopColor="#3AA0E8" stopOpacity="0.5" />
                        <stop offset="1" stopColor="#3AA0E8" stopOpacity="0.04" />
                    </linearGradient>
                    <radialGradient id="hsAmbient" cx="0.5" cy="0.4" r="0.7">
                        <stop offset="0" stopColor="#1B6FC2" stopOpacity="0.25" />
                        <stop offset="1" stopColor="#1B6FC2" stopOpacity="0" />
                    </radialGradient>
                    <filter id="hsShadow" x="-30%" y="-30%" width="160%" height="160%">
                        <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#000000" floodOpacity="0.35" />
                    </filter>
                    <filter id="hsGlow" x="-40%" y="-40%" width="180%" height="180%">
                        <feDropShadow dx="0" dy="0" stdDeviation="10" floodColor="#3AA0E8" floodOpacity="0.55" />
                    </filter>
                    <linearGradient id="hsShineGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                        <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.55" />
                        <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                    <clipPath id="hsPayslipClip">
                        <rect className="hs-payslip-reveal" x="26" y="32" width="184" rx="12" height="0" />
                    </clipPath>
                    <clipPath id="hsWin1Clip">
                        <rect x="288" y="128" width="46" height="40" rx="5" />
                    </clipPath>
                    <clipPath id="hsWin2Clip">
                        <rect x="352" y="128" width="46" height="40" rx="5" />
                    </clipPath>
                </defs>

                {/* ambient glow behind the scene */}
                <rect x="0" y="0" width="520" height="440" fill="url(#hsAmbient)" />

                {/* ground */}
                <rect x="8" y="374" width="504" height="6" rx="3" fill="rgba(255,255,255,0.16)" />

                {/* ── office building ── */}
                <rect x="200" y="56" width="304" height="320" rx="12" fill="url(#hsFacade)" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5" />
                <rect x="200" y="56" width="304" height="8" rx="4" fill="rgba(255,255,255,0.12)" />

                {/* sign */}
                <rect x="282" y="76" width="150" height="34" rx="9" fill="url(#hsSign)" filter="url(#hsShadow)" />
                <text x="357" y="98" textAnchor="middle" fontSize="15" fontWeight="800" letterSpacing="2.5" fill="#0C1C36">ORY FOLKS</text>

                {/* lit windows — venetian blinds + a glass sheen, not flat checkerboard boxes */}
                <rect className="hs-window" x="288" y="128" width="46" height="40" rx="5" fill="#3AA0E8" />
                <rect className="hs-window hs-window-2" x="352" y="128" width="46" height="40" rx="5" fill="#F5A623" />
                <g clipPath="url(#hsWin1Clip)">
                    <rect x="291" y="131" width="40" height="4" rx="2" fill="rgba(255,255,255,0.26)" />
                    <rect x="291" y="138" width="40" height="4" rx="2" fill="rgba(255,255,255,0.12)" />
                    <rect x="291" y="145" width="40" height="4" rx="2" fill="rgba(255,255,255,0.26)" />
                    <rect x="291" y="152" width="40" height="4" rx="2" fill="rgba(255,255,255,0.12)" />
                    <rect x="291" y="159" width="40" height="4" rx="2" fill="rgba(255,255,255,0.26)" />
                    <polygon points="284,168 306,124 320,124 298,168" fill="rgba(255,255,255,0.14)" />
                </g>
                <g clipPath="url(#hsWin2Clip)">
                    <rect x="355" y="131" width="40" height="4" rx="2" fill="rgba(255,255,255,0.26)" />
                    <rect x="355" y="138" width="40" height="4" rx="2" fill="rgba(255,255,255,0.12)" />
                    <rect x="355" y="145" width="40" height="4" rx="2" fill="rgba(255,255,255,0.26)" />
                    <rect x="355" y="152" width="40" height="4" rx="2" fill="rgba(255,255,255,0.12)" />
                    <rect x="355" y="159" width="40" height="4" rx="2" fill="rgba(255,255,255,0.26)" />
                    <polygon points="348,168 370,124 384,124 362,168" fill="rgba(255,255,255,0.14)" />
                </g>
                <rect x="288" y="128" width="46" height="40" rx="5" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
                <rect x="352" y="128" width="46" height="40" rx="5" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
                <rect x="284" y="168" width="54" height="4" rx="2" fill="rgba(255,255,255,0.16)" />
                <rect x="348" y="168" width="54" height="4" rx="2" fill="rgba(255,255,255,0.16)" />

                {/* glass entrance — taller than the walker, doors slide open on approach */}
                <rect x="204" y="248" width="84" height="126" rx="8" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
                <rect x="204" y="248" width="84" height="12" rx="6" fill="rgba(255,255,255,0.16)" />
                <rect className="hs-door-l" x="208" y="262" width="38" height="112" rx="3" fill="url(#hsGlass)" />
                <rect className="hs-door-r" x="246" y="262" width="38" height="112" rx="3" fill="url(#hsGlass)" />
                <line x1="246" y1="262" x2="246" y2="374" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
                <rect className="hs-door-l" x="234" y="308" width="3" height="14" rx="1.5" fill="#F5A623" />
                <rect className="hs-door-r" x="251" y="308" width="3" height="14" rx="1.5" fill="#F5A623" />

                {/* wall calendar */}
                <g filter="url(#hsShadow)">
                    <rect x="436" y="112" width="60" height="76" rx="8" fill="#FFFFFF" />
                    <path d="M436 120 a8 8 0 0 1 8-8 h44 a8 8 0 0 1 8 8 v14 h-60 Z" fill="#F5A623" />
                    <rect x="448" y="106" width="5" height="12" rx="2.5" fill="#0C1C36" />
                    <rect x="479" y="106" width="5" height="12" rx="2.5" fill="#0C1C36" />
                    <text x="466" y="128" textAnchor="middle" fontSize="10" fontWeight="800" letterSpacing="2" fill="#0C1C36">DAY</text>
                </g>
                {Array.from({ length: 30 }, (_, i) => (
                    <text key={i + 1} className={`hs-day-${i + 1}`} x="466" y="176" textAnchor="middle" fontSize="30" fontWeight="800" fill="#0B1B33">{i + 1}</text>
                ))}
                <text className="hs-day-31" x="466" y="176" textAnchor="middle" fontSize="30" fontWeight="800" fill="#1B6FC2">31</text>

                {/* ── workstation ── */}
                {/* desk */}
                <rect x="288" y="286" width="164" height="9" rx="4.5" fill="#2E5288" />
                <rect x="292" y="295" width="8" height="79" fill="#1E3A66" />
                <rect x="418" y="295" width="30" height="79" rx="3" fill="#1E3A66" />
                <line x1="422" y1="316" x2="444" y2="316" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
                <line x1="422" y1="338" x2="444" y2="338" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
                {/* monitor */}
                <rect x="328" y="228" width="68" height="50" rx="6" fill="#0B1B33" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
                <rect className="hs-screen" x="333" y="233" width="58" height="40" rx="3" fill="url(#hsScreenGrad)" />
                {/* tiny dashboard on screen */}
                <rect className="hs-bar" x="340" y="248" width="8" height="20" rx="2" fill="#3AA0E8" />
                <rect className="hs-bar hs-bar-2" x="353" y="242" width="8" height="26" rx="2" fill="#F5A623" />
                <rect className="hs-bar hs-bar-3" x="366" y="252" width="8" height="16" rx="2" fill="#7BC4F4" />
                <line x1="340" y1="239" x2="374" y2="239" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" />
                <rect x="356" y="278" width="12" height="8" fill="#1E3A66" />
                <rect x="348" y="285" width="28" height="3" rx="1.5" fill="#1E3A66" />
                {/* keyboard + mug */}
                <rect x="330" y="280" width="42" height="6" rx="3" fill="#10254A" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
                <g transform="translate(404 272)">
                    <rect x="0" y="0" width="12" height="13" rx="2.5" fill="#F5A623" />
                    <path d="M12 3 h4 a3 3 0 0 1 0 7 h-4" stroke="#F5A623" strokeWidth="2" />
                </g>
                {/* plant */}
                <path d="M462 374 l4 -22 h14 l4 22 Z" fill="#1E3A66" />
                <ellipse cx="466" cy="344" rx="6" ry="12" fill="#0FA47F" transform="rotate(-24 466 344)" />
                <ellipse cx="480" cy="344" rx="6" ry="12" fill="#0C8A6B" transform="rotate(24 480 344)" />
                <ellipse cx="473" cy="338" rx="5" ry="12" fill="#12B98D" />

                {/* ── walker (outside → door) ── */}
                <g className="hs-walker">
                    <g transform="translate(48 374)">
                        <Person legA="hs-leg-a" legB="hs-leg-b" armA="hs-arm-a" armB="hs-arm-b" briefcase />
                    </g>
                </g>

                {/* ── seated at the desk, typing ── */}
                <g className="hs-seated">
                    {/* office chair */}
                    <rect x="286" y="278" width="9" height="56" rx="4.5" fill="#2B4C86" />
                    <rect x="284" y="328" width="42" height="9" rx="4.5" fill="#2B4C86" />
                    <rect x="302" y="337" width="5" height="24" fill="#5B6B82" />
                    <rect x="284" y="359" width="42" height="5" rx="2.5" fill="#5B6B82" />
                    <circle cx="289" cy="368" r="4.5" fill="#5B6B82" />
                    <circle cx="321" cy="368" r="4.5" fill="#5B6B82" />
                    {/* hips + thigh + shin, feet on the floor */}
                    <rect x="298" y="314" width="22" height="14" rx="6" fill={TROUSER} />
                    <rect x="304" y="316" width="36" height="9" rx="4.5" fill={TROUSER} />
                    <rect x="332" y="318" width="9" height="50" rx="4.5" fill={TROUSER_DARK} />
                    <ellipse cx="339" cy="370" rx="6.5" ry="3.5" fill={SHOE} />
                    {/* torso, leaning slightly toward the screen */}
                    <g transform="rotate(-4 310 300)">
                        <rect x="299" y="278" width="23" height="40" rx="10" fill={SHIRT} />
                        <rect x="313" y="278" width="9" height="40" rx="4.5" fill={SHIRT_DARK} opacity="0.5" />
                    </g>
                    {/* typing arm — animation on the group, geometry static inside */}
                    <g className="hs-typing">
                        <rect x="312" y="284" width="30" height="7" rx="3.5" fill={SHIRT_DARK} transform="rotate(-4 312 284)" />
                        <circle cx="343" cy="284" r="4.2" fill={SKIN} />
                    </g>
                    {/* neck + head */}
                    <rect x="307" y="268" width="7" height="9" rx="2.5" fill={SKIN} />
                    <g transform="translate(311 260)">
                        <circle cx="0" cy="0" r="11.5" fill={SKIN} />
                        <path d="M -11.5 -1.5 A 11.5 11.5 0 0 1 11.5 -1.5 L 9 -1.5 A 9 8.5 0 0 0 -9 -1.5 Z" fill={HAIR} />
                        <path d="M -11.5 -1.5 A 11.5 11.5 0 0 1 -4 -10.8 L -4 -4 A 8 8 0 0 0 -9 -1.5 Z" fill={HAIR} />
                        <circle cx="6" cy="-0.5" r="1.4" fill={HAIR} />
                    </g>
                </g>

                {/* ── salary-credited notification ── */}
                <g className="hs-toast" filter="url(#hsShadow)">
                    <rect x="308" y="196" width="164" height="32" rx="10" fill="#FFFFFF" />
                    <circle cx="324" cy="212" r="8" fill="#DCFAF1" />
                    <text x="324" y="216" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0FA47F">₹</text>
                    <text x="338" y="209" fontSize="9" fontWeight="700" fill="#5B6B82">SALARY CREDITED</text>
                    <text x="338" y="222" fontSize="12" fontWeight="800" fill="#0B1B33">₹53,902.00</text>
                </g>
                <circle className="hs-tap" cx="452" cy="212" r="13" stroke="#F5A623" strokeWidth="2.5" />

                {/* ── payslip projection ── */}
                <polygon className="hs-beam" points="333,233 391,233 210,190 26,190" fill="url(#hsBeamGrad)" />
                <g className="hs-payslip">
                    <g className="hs-float" filter="url(#hsGlow)">
                        <g clipPath="url(#hsPayslipClip)">
                            <rect x="26" y="32" width="184" height="158" rx="12" fill="#FFFFFF" />
                            <rect x="26" y="32" width="184" height="30" rx="12" fill="#0C1C36" />
                            <rect x="26" y="52" width="184" height="10" fill="#0C1C36" />
                            <circle cx="44" cy="47" r="7" fill="#F5A623" />
                            <text x="56" y="51" fontSize="10.5" fontWeight="800" letterSpacing="1.5" fill="#FFFFFF">OFPS · PAYSLIP</text>
                            <text x="42" y="82" fontSize="9" fontWeight="700" fill="#5B6B82">GROSS EARNINGS</text>
                            <text x="194" y="82" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#0B1B33">₹58,333</text>
                            <line x1="42" y1="90" x2="194" y2="90" stroke="#E6EAF1" strokeWidth="1.5" />
                            <text x="42" y="104" fontSize="9" fontWeight="700" fill="#5B6B82">DEDUCTIONS · PF PT TDS</text>
                            <text x="194" y="104" textAnchor="end" fontSize="10.5" fontWeight="700" fill="#E5484D">− ₹4,431</text>
                            <line x1="42" y1="112" x2="194" y2="112" stroke="#E6EAF1" strokeWidth="1.5" />
                            <text x="42" y="140" fontSize="10" fontWeight="800" fill="#5B6B82">NET PAY</text>
                            <text x="42" y="162" fontSize="20" fontWeight="800" fill="#1B6FC2">₹53,902</text>
                            <rect x="132" y="146" width="62" height="21" rx="10.5" fill="#DCFAF1" />
                            <text x="163" y="160" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#065F46">LOCKED ✓</text>
                            <rect className="hs-shine" x="-40" y="32" width="50" height="158" fill="url(#hsShineGrad)" transform="skewX(-18)" />
                        </g>
                    </g>
                </g>

                {/* ── the happy dance ── */}
                <g className="hs-dancer">
                    <g className="hs-bounce">
                        <g transform="translate(258 374)">
                            <Person arms={false} face="front" />
                        </g>
                        {/* cheering arms raised, pivot at each shoulder */}
                        <g transform="translate(247 308)">
                            <g className="hs-limb hs-cheer-a">
                                <rect x="-3.5" y="-26" width="7" height="28" rx="3.5" fill={SHIRT_DARK} />
                                <circle cx="0" cy="-28" r="4.2" fill={SKIN} />
                            </g>
                        </g>
                        <g transform="translate(269 308)">
                            <g className="hs-limb hs-cheer-b">
                                <rect x="-3.5" y="-26" width="7" height="28" rx="3.5" fill={SHIRT} />
                                <circle cx="0" cy="-28" r="4.2" fill={SKIN} />
                            </g>
                        </g>
                    </g>
                    <circle className="hs-confetti" cx="228" cy="266" r="3.5" fill="#F5A623" />
                    <rect className="hs-confetti hs-confetti-2" x="286" y="256" width="7" height="7" rx="1.5" fill="#3AA0E8" />
                    <circle className="hs-confetti hs-confetti-3" cx="258" cy="248" r="3.5" fill="#0FA47F" />
                    <rect className="hs-confetti hs-confetti-4" x="236" y="244" width="6" height="6" rx="1.5" fill="#E5484D" />
                    <circle className="hs-confetti hs-confetti-5" cx="298" cy="240" r="3" fill="#F5A623" />
                    <rect className="hs-confetti hs-confetti-6" x="268" y="236" width="6" height="6" rx="1.5" fill="#7BC4F4" />
                </g>
            </svg>
        </div>
    );
}
