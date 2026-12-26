// The back of the hand. The two outer fingers curl in the opposite direction.
function finger(x, y, angle, width, length) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${width} ${length})">
    <path fill="url(#reach-skin)" d="M-44 2 Q-43-30-3-36 Q37-37 44 0
      C48 45 27 74 30 115 C36 136 35 152 26 167 C18 188 20 223 21 239
      Q29 254 25 271 C23 287 38 318 39 335 C40 361 12 365 4 351
      Q-6 340-11 310 Q-15 285-23 272 Q-32 260-28 238
      C-24 213-28 186-36 167 Q-48 146-43 121 C-37 74-45 37-44 2Z"/>
    <path fill="#1a212c" opacity=".68" d="M15 22 C25 80 5 102 15 133
      Q22 158 9 177 Q7 220 16 245 L11 264 Q12 303 28 334 L36 343
      C42 322 21 285 25 271 Q28 250 21 239 C17 192 22 172 28 161
      C42 133 20 108 38 48 L42 14Z"/>
    <path fill="#ced9ca" opacity=".55" d="M-22 2 Q-9 6-4 26 L-14 112 L-29 123
      Q-23 75-34 36Z M-24 156 Q-7 176-6 205 L-13 237 L-22 232 Q-18 198-31 173Z"/>
    <ellipse fill="url(#reach-joint)" cx="0" cy="4" rx="48" ry="46"/>
    <ellipse fill="url(#reach-joint)" cx="-5" cy="139" rx="37" ry="31"/>
    <ellipse fill="url(#reach-joint)" cx="-2" cy="251" rx="26" ry="23"/>
    <path fill="none" stroke="#1e2935" stroke-width="3" opacity=".67" d="M-30 23 Q-3 41 25 21
      M-33 122 Q-14 112 9 124 M-35 141 Q-16 129 21 145 M-28 151 Q-8 142 19 153
      M-18 160 L2 157 M-20 241 Q-10 234 13 242 M-21 261 Q-5 253 15 258"/>
    <path fill="url(#reach-tip)" d="M-17 268 Q-10 282 15 271 Q16 304 35 337
      Q38 350 20 355 Q5 358-1 337 Q-7 295-17 268Z"/>
    <path fill="url(#reach-nail)" stroke="#20222a" stroke-width="2"
      d="M-3 301 Q9 281 23 293 C37 314 31 347 53 378 Q20 363 9 345 Q-2 327-3 301Z"/>
    <path fill="#d5dcca" opacity=".58" d="M0 303 Q6 296 13 297 Q9 323 26 356 Q3 331 0 303Z"/>
  </g>`;
}

export const hand = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 740" width="100%" aria-hidden="true">
  <defs>
    <linearGradient id="reach-skin" x2="1" y2=".04">
      <stop stop-color="#283137"/><stop offset=".16" stop-color="#707e7b"/>
      <stop offset=".33" stop-color="#bdc7b7"/><stop offset=".52" stop-color="#878e82"/>
      <stop offset=".68" stop-color="#596564"/><stop offset=".91" stop-color="#141d26"/>
      <stop offset="1" stop-color="#435356"/>
    </linearGradient>
    <radialGradient id="reach-joint" cx=".39" cy=".33" r=".66">
      <stop stop-color="#e1e1cb"/><stop offset=".34" stop-color="#9ca99d"/>
      <stop offset=".68" stop-color="#565d60"/><stop offset="1" stop-color="#262733" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="reach-tip" x2=".1" y2="1">
      <stop stop-color="#534652" stop-opacity="0"/><stop offset=".6" stop-color="#574856"/>
      <stop offset="1" stop-color="#131423"/>
    </linearGradient>
    <linearGradient id="reach-nail" x2=".1" y2="1">
      <stop stop-color="#201528"/><stop offset=".22" stop-color="#656166"/>
      <stop offset=".4" stop-color="#3d393b"/><stop offset=".85" stop-color="#100f16"/>
      <stop offset="1" stop-color="#636458"/>
    </linearGradient>
    <linearGradient id="reach-wrist" x2=".1" y2="1">
      <stop stop-color="#080d14"/><stop offset=".53" stop-color="#1e2b33" stop-opacity=".6"/>
      <stop offset="1" stop-color="#36484a" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <!-- Wrist, palm and the web between thumb and forefinger. -->
  <path fill="url(#reach-skin)" d="M283-4 H482 Q475 54 481 88
    C492 122 516 151 526 191 Q541 219 563 258 L548 314
    Q506 299 479 346 Q444 334 396 365 Q355 345 299 356 L211 306
    C201 272 170 295 150 332 L108 268 Q156 236 195 177
    Q215 142 253 116 Q278 93 283-4Z"/>
  <!-- The thumb bends across the palm. -->
  <path fill="url(#reach-skin)" d="M236 175 Q201 197 154 234 C119 258 94 245 69 294
    Q34 350 34 375 Q18 400 33 425 C43 440 41 485 74 500
    Q94 508 98 484 Q89 446 95 418 Q105 400 99 377
    Q112 356 156 330 Q188 286 208 287Z"/>
  <path fill="#20202c" opacity=".68" d="M205 239 C173 284 125 278 90 331
    Q67 374 78 409 L83 463 L97 483 Q89 426 99 405 L99 377 Q105 361 158 329 Q204 268 214 291Z"/>
  <path fill="#bdc9b9" opacity=".53" d="M187 228 Q101 265 82 292 Q49 328 42 376 Q80 286 131 277Z"/>
  <ellipse fill="url(#reach-joint)" cx="112" cy="287" rx="43" ry="42"/>
  <ellipse fill="url(#reach-joint)" cx="63" cy="395" rx="36" ry="39"/>
  <path fill="url(#reach-nail)" stroke="#25242b" stroke-width="3" d="M43 444 Q55 422 76 435 Q84 482 113 521 Q45 495 43 444Z"/>
  <path fill="#cbd2bf" opacity=".59" d="M47 446 Q53 439 61 439 Q65 478 95 506 Q48 478 47 446Z"/>
  <!-- Extensor tendons fan out over the knuckles. -->
  <path fill="#1b202d" opacity=".62" d="M340 111 Q295 206 269 271 L295 292 Q320 177 340 111Z
    M371 87 Q382 198 365 309 L389 322 Q396 191 371 87Z
    M413 105 Q452 175 464 278 L479 302 Q467 177 413 105Z
    M448 99 Q522 205 532 269 L554 260 Q538 200 448 99Z"/>
  <path fill="none" stroke="#d1dcc7" opacity=".58" stroke-linecap="round" stroke-width="10"
    d="M329 82 Q273 203 246 284 M357 87 Q350 204 338 284 M391 84 Q423 201 428 280 M427 98 Q489 190 507 258"/>
  <path fill="none" stroke="#34374b" opacity=".65" stroke-width="4" d="M295 11 Q326 113 293 133 T224 246
    M310 65 Q281 118 267 119 M386 47 Q368 115 403 140 Q440 184 369 237 L346 264
    M399 214 Q439 219 478 245 M179 284 Q156 265 115 276 M35 393 Q62 384 82 399 M39 404 Q61 394 84 408"/>
  <path fill="url(#reach-wrist)" d="M283-4 H482 Q475 54 481 88 C492 122 516 151 526 191 L198 178 Q215 142 253 116 Q278 93 283-4Z"/>
  ${finger(528, 275, -26, -.84, .81)}
  ${finger(439, 311, -14, -.98, 1)}
  ${finger(251, 306, 22, 1.03, .97)}
  ${finger(346, 321, 10, 1.06, 1.08)}
</svg>`;
