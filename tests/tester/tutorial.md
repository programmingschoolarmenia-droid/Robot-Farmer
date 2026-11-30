# First-time tutorial
Code: `js/ui/tutorial.js`, `css/tutorial.css`, `js/lang/gate.js` (`commandLine`), `config/bridgy.json → tutorial`. Plan: `~/.claude/plans/bridgys-farm-tutorial.md`.

- [ ] A new account and a new guest farm (and a guest's «Սկսել նորից») get «Առաջին անգա՞մ ես այստեղ»; an old farm never does. The switch is on; turned off, Bridgy's line and the button change. Off, Esc and the Back key go straight to the farm.
- [ ] The window fits at 390×844, 320×640 and on a phone on its side (844×390: Bridgy beside the card), with «Սկսել» on screen.
- [ ] All 11 steps, played like a 10-year-old (real taps, real typing): each lights the right thing, the arrow points at it, the bubble never covers it or the line being typed, «Հաջորդը» is always on screen. Phone first: 360×800, 390×844, 320×640, 844×390, then 1366×768.
- [ ] In a "look" step the lit button does nothing (only «Հաջորդը»); in a "do" step the lit thing is the only thing that works. Taps elsewhere just wiggle the way on.
- [ ] Typing: tips come only after a pause (no `;`, no `()`, a capital letter, Armenian or Cyrillic letters, 9/0 instead of ( ), another command). An unknown name after ▶ is said in the bubble, never in Bridgy's big error dialog. The whole `havaqel();` line is never shown.
- [ ] Phones: the arrow goes to `salto()` in the word strip, then to `;` (the keys scroll to it), then to ▶ (the keys scroll back). With the keyboard open the bubble is small and the typed line stays visible.
- [ ] Closing the tab in the middle: the next visit continues at the same step. «◀» and the Back key go one step back without undoing anything; on step 1 Back skips.
- [ ] «Բաց թողնել» skips at once; Bridgy's bubble names the book's «Ինչպես խաղալ» and «Բրիջի, օգնի՛ր» glows. A skipped farm without wheat after 3 minutes of play gets Bridgy's offer once.
- [ ] Nothing else talks over it: no news (luck, season, weather), no guest reminder, no «first task done» dialog; they come after it.
- [ ] After it, the first time Research opens: the `while` card, then «Գնել» (or its price and «Լավ»); after buying, Bridgy's usual `while` lesson.
- [ ] Bridgy's book → «Ինչպես խաղալ» (short «Ուսուցում» on phones and tablets) replays it; with the first wheat already there, every step only shows, and the student's code stays exactly as it was.
- [ ] Low graphics: no animations, the text appears at once. The large font: the bubble still fits (it scrolls inside, «Հաջորդը» stays reachable).
- [ ] English and Russian: every text translated, command names `{flip}`/`{harvest}` in the language's own names, button names in quotes match the buttons.
- [ ] A double-tap on «Խաղալ որպես հյուր» or «Գրանցվել» (second tap 100–400 ms later): the window slides in under the finger; the second tap must not flip the switch off.
- [ ] Small phones in the app (360×592, 320×568): on arriving at step 5 the arrow points at line 1 and the bubble leaves the code and the keys visible before the keyboard opens.
