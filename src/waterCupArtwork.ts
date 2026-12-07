/** Glass is translucent on any desktop background. Full and empty share every
 * contour and the sunflower; only the water group changes visibility. */
export const WATER_CUP_ARTWORK = `<svg viewBox="0 0 680 616" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="water-glass-edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7e3b9"/><stop offset=".24" stop-color="#cbdde4" stop-opacity=".65"/><stop offset=".52" stop-color="#f5e1ba" stop-opacity=".95"/><stop offset=".77" stop-color="#d2e6ee" stop-opacity=".7"/><stop offset="1" stop-color="#e9cda3"/></linearGradient>
  <linearGradient id="water-glass-body"><stop stop-color="#e8f2f4" stop-opacity=".07"/><stop offset=".25" stop-color="#e8f2f4" stop-opacity=".015"/><stop offset=".7" stop-color="#e8f2f4" stop-opacity=".025"/><stop offset="1" stop-color="#e8f2f4" stop-opacity=".12"/></linearGradient>
  <linearGradient id="water-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b4e4e9" stop-opacity=".14"/><stop offset="1" stop-color="#72b6c7" stop-opacity=".40"/></linearGradient>
  <linearGradient id="water-petal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7d677"/><stop offset=".55" stop-color="#eeb84c"/><stop offset="1" stop-color="#d89a36"/></linearGradient>
  <clipPath id="water-cup-body-clip"><path d="M66 131C66 102 154 80 265 80S465 101 465 131L435 507C432 541 353 563 269 563S108 542 104 510Z"/></clipPath>
</defs>
<g fill="none" stroke="#6e7779" stroke-opacity=".70" stroke-width="11" stroke-linejoin="round">
<path d="M459 195C553 145 650 209 650 304C650 404 566 477 444 498"/>
<path d="M66 131L104 510C108 542 184 563 269 563S432 541 435 507L465 131"/>
<ellipse cx="265" cy="131" rx="199" ry="51"/>
</g>
<path d="M459 195C553 145 650 209 650 304C650 404 566 477 444 498L449 475C550 453 626 385 626 306C626 228 555 178 457 218Z" fill="url(#water-glass-body)" stroke="url(#water-glass-edge)" stroke-width="4"/>
<path d="M463 205C553 160 639 216 639 305C639 393 563 464 448 486" fill="none" stroke="#e4e9e7" stroke-opacity=".35" stroke-width="3"/>
<path d="M66 131L104 510C108 542 184 563 269 563S432 541 435 507L465 131" fill="url(#water-glass-body)" stroke="url(#water-glass-edge)" stroke-width="3.4"/>
<g class="water-cup-fill" clip-path="url(#water-cup-body-clip)">
  <path d="M73 208H462L435 510C432 541 353 563 269 563S108 542 104 510Z" fill="url(#water-fill)"/>
  <ellipse cx="267" cy="208" rx="191" ry="37" fill="#c8f2f0" fill-opacity=".09" stroke="#679ca9" stroke-opacity=".9" stroke-width="5.5"/>
  <path d="M78 210C94 229 175 242 267 242S438 228 459 210" fill="none" stroke="#d4f0ec" stroke-opacity=".95" stroke-width="3.5"/>
</g>
<ellipse cx="265" cy="131" rx="199" ry="51" fill="none" stroke="url(#water-glass-edge)" stroke-width="4.3"/>
<ellipse cx="265" cy="130" rx="193" ry="46" fill="none" stroke="#f8e9cc" stroke-opacity=".40" stroke-width="2.2"/>
<path d="M78 157L114 500C120 531 187 548 270 548S419 528 424 498L453 158" fill="none" stroke="#d3e8ed" stroke-opacity=".29" stroke-width="2"/>
<path d="M92 175L121 477Q123 491 132 495L112 178Z" fill="#fff2d6" fill-opacity=".16"/>
<path d="M414 169L397 478L415 483L442 163Z" fill="#e0f3f4" fill-opacity=".07"/>
<path d="M112 510C151 552 384 559 430 509M126 519C184 551 366 549 419 520" fill="none" stroke="url(#water-glass-edge)" stroke-width="2.7"/>
<path d="M265 404C268 434 258 457 245 474M260 443C283 423 301 426 308 433C294 447 276 448 260 443" fill="none" stroke="#b0ac75" stroke-width="3.2" stroke-linecap="round"/>
<path d="M261 442C282 423 299 426 307 433C292 447 276 447 261 442Z" fill="#b6b17a" fill-opacity=".9"/>
<g fill="url(#water-petal)" stroke="#e6b044" stroke-width=".65">
${Array.from({length:15},(_,i)=>`<path d="M267 371C249 359 252 335 266 325C280 337 282 359 267 371Z" transform="rotate(${i*24} 267 374)"/>`).join('')}
</g>
<ellipse cx="267" cy="374" rx="18" ry="16" fill="#98703b" stroke="#d29a49" stroke-width="1.5"/>
<g fill="#d4ad65" opacity=".8">${[[260,369],[269,366],[274,373],[263,377],[270,381],[255,375],[276,381]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="1.25" ry="1.8"/>`).join('')}</g>
</svg>`;
