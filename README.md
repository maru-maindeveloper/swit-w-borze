# Świt w Borze (Polski Las — Demoscene Edition)

100% proceduralny pierwszoosobowy symulator spaceru i grzybobrania w czystym JavaScript + WebGL2 (`#version 300 es`) + Web Audio API — budowany do jednego samowystarczalnego pliku [`index.html`](index.html).

- Zasady pracy i obowiązkowa pętla testowa: [`AGENTS.md`](AGENTS.md)
- Wizja gry i plan 4 etapów: [`DECISIONS.md`](DECISIONS.md)

## Uruchomienie i build
- **Build produkcyjny (demoscene):** `node build.js` → generuje `./index.html` (zero zależności).
- **Tryb deweloperski:** uruchom lokalny serwer HTTP w katalogu głównym i otwórz `dev.html`.
