# AGENTS.md — Żelazne reguły projektu „Świt w Borze (Polski Las — Demoscene Edition)”

Ten plik definiuje bezwzględne zasady obowiązujące każdego agenta i współtwórcę pracującego w tym repozytorium.

## 1. 100% proceduralność i czystość technologiczna
- **Dozwolone technologie:** czysty JavaScript (ES Modules w `src/`), **WebGL2** (`#version 300 es`), **Web Audio API**, czysty HTML/CSS oraz zero-zależnościowy **Node.js** do budowania.
- **ZAKAZ zewnętrznych zasobów:** zero plików `.png`, `.jpg`, `.webp`, `.svg` (jako zewnętrznych zasobów), `.glb`, `.gltf`, `.obj`, `.mp3`, `.wav`, `.ogg`, fontów zewnętrznych czy CDN.
- **ZAKAZ bibliotek i frameworków:** zero Three.js, Babylon.js, PixiJS, GSAP, bundlerek typu Vite/Webpack/esbuild, paczek `npm` i pliku `node_modules`.
- Wszystkie tekstury, geometrie, niebo, mgła, roślinność, grzyby, animacje i dźwięki muszą być generowane **w 100% proceduralnie w kodzie i shaderach**.
- Nie dodawaj zewnętrznych odwołań sieciowych w finalnym pliku `./index.html` (nawet favicon powinien być inline data URI).

## 2. Architektura modułowa w `src/`
- Pracuj wyłącznie w małych, spójnych, czytelnych modułach w katalogu `src/`:
  - `src/core/` — infrastruktura WebGL2, ładowanie shaderów, narzędzia matematyczne/szum/PRNG, pętla gry.
  - `src/shaders/` — osobne pliki shaderów `.vert` i `.frag` (każdy zaczyna się od `#version 300 es`).
  - `src/world/` — (etapy 1–3) teren, niebo, roślinność, grzyby, mikoryza.
  - `src/player/` — (etap 1) sterowanie FPS, kolizje z terenem, kamera Bodycam Grzybiarza.
  - `src/audio/` — (etap 4) proceduralne audio 3D oparte o Web Audio API.
  - `src/style.css` — minimalistyczne style (pełnoekranowe płótno, zero HUD).
  - `src/main.js` — punkt wejścia łączący moduły.
- Tryb deweloperski: **`dev.html`** ładuje bezpośrednio moduły ES z `src/` oraz pobiera pliki shaderów `.vert` / `.frag` przez `fetch`.
- Utrzymuj małe, skoncentrowane pliki; unikaj monoli­tów w jednym pliku `.js`.

## 3. Samowystarczalny build (`build.js` → `./index.html`)
- Skrypt **`build.js`** (czysty Node.js, zero zależności zewnętrznych) musi sklejać cały kod JS, CSS oraz wszystkie pliki `.vert` i `.frag` z `src/` w **JEDEN samowystarczalny plik demoscene `./index.html`** w katalogu głównym.
- `./index.html` nie może wykonywać żadnych żądań `fetch` ani ładować zewnętrznych plików — ma działać autonomicznie także po otwarciu lokalnie.
- Nie edytuj `./index.html` ręcznie — zawsze generuj go przez `node build.js`.

## 4. OBOWIĄZKOWA PĘTLA TESTOWA po każdej zmianie
Po każdej zmianie kodu, shaderów lub stylów wykonaj **wszystkie** poniższe kroki w kolejności:

1. **(a) Build:** uruchom `node build.js` i upewnij się, że zakończył się kodem `0` bez błędów składni.
2. **(b) Serwer HTTP:** uruchom lokalny serwer HTTP w katalogu głównym projektu (np. wbudowany serwer Node.js lub Python `http.server`).
3. **(c) Przeglądarka:** otwórz `http://127.0.0.1:<port>/index.html` w przeglądarce (Browser Use).
4. **(d) Konsola JS / WebGL2:** sprawdź konsolę deweloperską — wymagane **0 błędów shaderów, 0 błędów linkowania programów, 0 błędów JS i 0 brakujących zasobów (404)**.
5. **(e) Zrzut ekranu i ocena wizualna:** wykonaj zrzut ekranu i uczciwie oceń, czy scena renderuje się poprawnie (brak czarnego ekranu, artefaktów, bandingu, uciętego kadru, poprawne oświetlenie i klimat).
6. **(f) Poprawki w pętli:** jeśli wystąpią błędy lub obraz wygląda źle — popraw przyczynę w `src/`, wróć do punktu (a) i powtarzaj aż rezultat będzie idealny.
7. **(g) Publikacja:** po udanym teście (i wyłączeniu tymczasowego serwera HTTP) wykonaj:
   ```bash
   git add -A
   git commit -m "<krótki opis zmiany>"
   git push origin main
   ```

## 5. Dyscyplina jakości i wydajności
- Każda kompilacja shadera przechodzi przez `src/core/gl.js`, który w przypadku błędu wypisuje dokładny numer linii i problematyczny fragment kodu przez `console.error`.
- Cel wydajnościowy: **60 FPS** na typowym współczesnym GPU (ograniczanie `devicePixelRatio`, unikanie zbędnych alokacji w pętli renderowania, instancing dla flory).
- Zero HUD podczas spaceru — menu wyłącznie pod `Tab`, kamera „Bodycam Grzybiarza” przełączana pod `B`.
- Deterministyczny seed świata: ten sam seed musi zawsze generować ten sam układ terenu, roślinności i stanowisk grzybów.
