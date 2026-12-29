// The right-hand panel of the 720 × 260 title. Draw from the distant
// portcullis toward the viewer, with all perspective lines meeting at the gate.
export function dungeonBanner(id: string): string {
  const url = (name: string) => "url(#" + id + "-" + name + ")";
  const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join("");
  function arch(radius: number, depth: number, count: number) {
    const point = (i: number, r: number) => {
      const a = (i * Math.PI) / count;
      return (Math.cos(a) * r).toFixed(1) + "," + (-Math.sin(a) * r).toFixed(1);
    };
    return repeat(count, (i) => {
      const key = i === (count - 1) / 2;
      const r = radius - (key ? 7 : 0),
        outer = radius + depth + (key ? 4 : 0);
      return `<path d="M${point(i, r)} L${point(i, outer)} ${point(i + 1, outer)} ${point(i + 1, r)}Z" fill="${key ? "#827562" : ["#46525b", "#34444f", "#52606a", "#3d4852"][i % 4]}" stroke="#101721" stroke-width="1.6"/>
      <path d="M${point(i, r + 2)} L${point(i, outer - 2)} ${point(i + 1, outer - 2)}" fill="none" stroke="#e5cc96" stroke-opacity=".32"/>`;
    });
  }
  function pier(side: number) {
    return `<g transform="scale(${side} 1)">
      ${repeat(5, (i) => `<rect x="83" y="${i * 22}" width="35" height="21" rx="1" fill="${url("pillar")}" stroke="#111b24"/>`)}
      <path d="M77 0H126V9H122V16H80V9H77ZM80 94H122V101H128V114H75V101H80Z" fill="${url("pillar")}" stroke="#101921" stroke-width="2"/>
      <path d="M76 102H127M78 2H125M85 17V94" stroke="#d6b67e" opacity=".6"/>
    </g>`;
  }
  function torch(x: number) {
    return `<g transform="translate(${x} 20)">
      <circle r="114" fill="${url("fire")}"/>
      <path d="M-5 39V18L0 13L5 18V39L0 44Z" fill="#352522" stroke="#17171d"/>
      <path d="M0 31V8" stroke="#17171d" stroke-width="6"/>
      <path d="M-11 0H11L6 13H-6Z" fill="#462825" stroke="#161722" stroke-width="2"/>
      <path d="M-11 1H11M-7 9H7" stroke="#e89848" stroke-width="2"/>
      <path d="M-8 0Q-15 -9 -6 -21L-5 -12Q2 -24 -2 -36Q10 -26 6 -16L10 -20Q13 -6 7 0Z" fill="#ff892b"/>
      <path d="M-6 0Q-9 -6 -3 -14L-2 -9L3 -23Q3 -12 7 -8L5 0Z" fill="#fff3a6"/>
      <path d="M-11 -29l2 -5M8 -38l1 -3M-4 -45l2 -3" stroke="#ffd574" stroke-width="1.7"/>
    </g>`;
  }
  return `<defs>
    <pattern id="${id}-stone" width="114" height="52" patternUnits="userSpaceOnUse">
      <rect width="114" height="52" fill="#10171e"/>
      ${repeat(
        6,
        (i) => `<g transform="translate(${(i % 3) * 57 - (i < 3 ? 0 : 28)} ${i < 3 ? 0 : 26})">
        <rect x="1" y="1" width="55" height="24" rx="2" fill="${["#333d48", "#283642", "#34404c", "#26313e", "#39434c", "#26313e"][i]}"/>
        <path d="M2 21V3H53" stroke="#84919a" opacity=".33" fill="none"/>
        <path d="M4 22H52V5" stroke="#0a121e" opacity=".45" fill="none"/></g>`,
      )}
    </pattern>
    <linearGradient id="${id}-pillar"><stop stop-color="#79715f"/><stop offset=".18" stop-color="#54565a"/><stop offset=".82" stop-color="#313c49"/><stop offset="1" stop-color="#171f2a"/></linearGradient>
    <radialGradient id="${id}-fire"><stop stop-color="#ffdd76" stop-opacity=".95"/><stop offset=".18" stop-color="#ff921a" stop-opacity=".64"/><stop offset="1" stop-color="#e04a11" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}-mist" cy=".82" r=".78"><stop stop-color="#a4ebd7"/><stop offset=".35" stop-color="#427f86"/><stop offset="1" stop-color="#0d1926"/></radialGradient>
    <linearGradient id="${id}-floor" x2="0" y2="1"><stop stop-color="#43616a"/><stop offset="1" stop-color="#10151f"/></linearGradient>
    <radialGradient id="${id}-shade" r=".65"><stop offset=".52" stop-color="#070d19" stop-opacity="0"/><stop offset="1" stop-color="#060c16" stop-opacity=".83"/></radialGradient>
  </defs>
  <g transform="translate(504 108)">
    <rect x="-244" y="-108" width="460" height="260" fill="${url("stone")}"/>
    <path d="M-244 95H216V152H-244Z" fill="${url("floor")}"/>
    <path d="M-244 109H216M-244 131H216${repeat(11, (i) => "M" + (i - 5) * 19 + " 95L" + (i - 5) * 68 + " 152")}" stroke="#0c1520" stroke-width="2"/>
    <path d="M-83 103V0A83 83 0 0 1 83 0V103Z" fill="#111d28"/>
    <g transform="translate(0 25) scale(.69)">${arch(76, 19, 15)}${pier(1)}${pier(-1)}</g>
    <path d="M-52 93V25A52 52 0 0 1 52 25V93Z" fill="${url("mist")}"/>
    <clipPath id="${id}-passage"><path d="M-33 72V35A33 33 0 0 1 33 35V72Z"/></clipPath>
    <g clip-path="${url("passage")}">
      <rect x="-34" width="68" height="72" fill="${url("mist")}"/>
      ${repeat(7, (i) => `<path d="M${(i - 3) * 9 - 2} -2V46l2 7 2 -7V-2Z" fill="#101e2a"/>`)}
      <path d="M-34 20H34M-34 37H34" stroke="#152330" stroke-width="4"/>
      ${repeat(7, (i) => `<circle cx="${(i - 3) * 9}" cy="37" r="1" fill="#617478"/>`)}
    </g>
    <path d="M-33 72V35A33 33 0 0 1 33 35V72" fill="none" stroke="#101d2a" stroke-width="6"/>
    <g transform="translate(0 35) scale(.43)">${arch(79, 18, 13)}</g>
    <path d="M-38 35V72M38 35V72" stroke="#34434d" stroke-width="5"/>
    ${repeat(6, (i) => `<rect x="${-35 - 9 * i}" y="${71 + i * 7}" width="${70 + 18 * i}" height="7" fill="#172531"/><path d="M${-35 - 9 * i} ${71 + i * 7}h${70 + 18 * i}" stroke="#86bbb6" stroke-width="2.4"/>`)}
    ${arch(83, 35, 17)}${pier(1)}${pier(-1)}
    ${[-1,1].map(side=>`<g transform="scale(${side} 1)">
      <path d="M83 90L45 132H86L110 96ZM117 97L103 137H143L149 100Z" fill="#12202b"/>
      <path d="M57 126L82 97M106 132L118 101M87 138H40" fill="none" stroke="#657175" opacity=".52" stroke-width="1.6"/>
      <path d="M163 -89V-33L178 -16L192 -33V-89Z" fill="#602f30" stroke="#1a1720" stroke-width="2"/>
      <path d="M167 -86V-36L178 -24L188 -36V-86M178 -74L172 -57L178 -41L184 -57Z" stroke="#be8042" fill="none" stroke-width="2"/>
      <path d="M159 -88H196" stroke="#a16e45" stroke-width="4"/>
      </g>`).join("")}
    ${torch(-146)}${torch(146)}
    <g fill="none" stroke="#10141c" stroke-width="5" stroke-dasharray="7 2"><path d="M-225 -86Q-168 12 -106 -76M102 -91Q160 -10 218 -103M185 -108V-15"/></g>
    <g fill="#252d36" stroke="#0b131e" stroke-width="2"><path d="M-222 146L-198 93L-177 90L-154 123L-136 114L-98 152ZM120 152L141 118L163 116L181 98L216 105V152Z"/></g>
    <path d="M-197 94L-177 90L-159 118M142 119L163 116L182 98L201 103" fill="none" stroke="#af7743" stroke-width="3"/>
    <rect x="-244" y="-108" width="460" height="260" fill="${url("shade")}"/>
  </g>`;
}
