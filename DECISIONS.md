# DECISIONS.md — Wizja gry i decyzje projektowe

**Tytuł:** Świt w Borze (Polski Las — Demoscene Edition)  
**Gatunek:** Pierwszoosobowy symulator spaceru i grzybobrania (mindfulness)  
**Forma dystrybucji:** Pojedynczy samowystarczalny plik `./index.html` (100% proceduralny)

---

## 1. Wizja artystyczna i klimat
- **Sceneria:** Pagórkowaty bór mieszany ziemi łódzkiej — łagodne wzniesienia, piaszczyste skarpy, zagłębienia z wilgotnym mchem, leśne polanki.
- **Pora dnia i pogoda:** **Sierpniowy poranek tuż po rosie** — niskie, ciepłe słońce przebijające się przez chłodną mgłę przygruntową, delikatne chmury pierzaste i warstwowe, chłodny błękit w zenicie przechodzący w złocisto-brzoskwiniowy horyzont.
- **Tempo i nastrój:** Kontemplacyjny, wyciszający (mindfulness) — brak presji czasu, punktów arcade czy wrogów. Celem jest niespieszne zanurzenie w atmosferze polskiego lasu.

## 2. Architektura świata
- **Rozmiar:** **200 × 200 m**, **bezszwowo zapętlony (toroidal wrapping)** w obu osiach X i Z — gracz może iść bez końca w dowolnym kierunku bez niewidzialnych ścian i szwów w terenie czy roślinności.
- **Determinizm:** Cały świat (rzeźba terenu, ścieżki, drzewa, runo, stanowiska grzybów i sieć mikoryzowa) powstaje z **deterministycznego seeda**.
- **Wydajność:** Docelowo **60 FPS** — pełnoekranowe shadery zoptymalizowane pod WebGL2 (`#version 300 es`), ograniczony DPR, instancing geometrii i brak alokacji pamięci w pętli `requestAnimationFrame`.

## 3. Interfejs i kamera
- **Zero HUD:** Na ekranie nie ma stale widocznych liczników, pasków, celowników ani napisów.
- **Menu pod `Tab`:** Minimalistyczne, półprzezroczyste menu wywoływane klawiszem `Tab` (seed, ustawienia grafiki/dźwięku, sterowanie, koszyk grzybiarza).
- **Kamera „Bodycam Grzybiarza” (przełączana pod `B`):**
  - Tryb domyślny: naturalna pierwszoosobowa kamera spacerowicza z subtelnym kołysaniem kroków.
  - Tryb Bodycam (`B`): szerszy kąt widzenia (subtelna dystorsja obiektywu), niższe osadzenie na wysokości klatki piersiowej, bardziej fizyczna bezwładność kroków, delikatna winieta / mikro-szum sensora / subtelna aberracja chromatyczna — wciąż z pełnym poszanowaniem czytelności i klimatu.

## 4. Plan realizacji (4 etapy)

### Etap 1 — Fundament: Teren, mgła, niebo, ruch, bodycam
- Bezszwowo zapętlony teren 200 × 200 m (szum periodyczny z deterministycznego seeda, ściółka, mech, piasek, normalne, mikro-detale rosy).
- Atmosferyczne poranne niebo ze słońcem, chmurami i subtelnym ditheringiem (szkielet startowy zrealizowany w inicjalizacji).
- Warstwowa mgła przygruntowa i perspektywa powietrzna.
- Ruch pierwszoosobowy (WASD + mysz / Pointer Lock, kucanie do oglądania runa), płynne podążanie za wysokością terenu.
- Przełącznik kamery **Bodycam Grzybiarza** (`B`) oraz minimalistyczne menu (`Tab`).

### Etap 2 — Flora i światło: Sosny, brzozy, paprocie, trawy, god rays
- Proceduralne sosny zwyczajne (kora łuszcząca się, rudy odcień w górnej części pnia, korony iglaste) i brzozy (biała kora z ciemnymi pęknięciami, delikatne gałązki).
- Runo leśne: paprocie, kępy traw, borówczyska i wrzosy z falowaniem na wietrze.
- Instancjonowane renderowanie pod 60 FPS oraz bezszwowe zawijanie obiektów względem gracza.
- Promienie wolumetryczne (**god rays**) przecinające mgłę między pniami drzew.

### Etap 3 — Grzybobranie i mikoryza
- Proceduralne gatunki polskich grzybów (borowik szlachetny, podgrzybek brunatny, maślak, kurka, koźlarz, muchomor czerwony jako element krajobrazu).
- Ukryty model **mikoryzy**: powiązania między gatunkami drzew (sosna/brzoza), wilgotnością terenu, nachyleniem stoku i występowaniem grzybów.
- Subtelna interakcja zbierania (pochylenie/kucnięcie, obejrzenie grzyba, odłożenie do wiklinowego koszyka widocznego wyłącznie w trybie inspekcji lub w menu `Tab`).
- Rosnąca liczba zebranych okazów i deterministyczne stanowiska (grzybnie).

### Etap 4 — Audio 3D i szlif
- 100% proceduralne **Web Audio API** z przestrzennym pozycjonowaniem 3D (HRTF / `PannerNode`).
- Szum koron sosen na wietrze, poranny śpiew ptaków leśnych (kukułka, dzięcioł, rudzik/drozd), odgłosy kroków dopasowane do podłoża (mech, suche igliwie, piasek, chrzęst gałązek), subtelne brzęczenie owadów w słońcu.
- Dźwięk zbioru grzyba i delikatnego szeleścenia w koszyku.
- Finalna optymalizacja FPS, kalibracja kolorystyki świtu, weryfikacja na różnych rozdzielczościach i finalny build `./index.html`.
