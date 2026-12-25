# spinskate

**Na płasko**: przeglądarkowa gra o deskorolce na smartfon. Telefon jest deską, a steruje się wyłącznie akcelerometrem, bez dotykania ekranu.

Cała gra to jeden plik, `index.html`, bez zależności i bez budowania. Z sieci wczytuje tylko font Archivo.

## Uruchomienie

Otwórz stronę na telefonie w Safari lub Chrome. Czujnik ruchu działa tylko przez HTTPS, np. z GitHub Pages. Safari na iPhonie wymaga jednego stuknięcia, żeby zezwolić na czujnik.

1. Trzymaj telefon pionowo lub poziomo, żeby wybrać układ.
2. Połóż go na płasko i nie ruszaj. Gra ruszy sama.

Najlepiej włączyć w telefonie blokadę obracania ekranu.

## Sterowanie

| Ruch telefonu | Efekt |
|---|---|
| Przechył do tyłu, potem szybki flick do przodu | Ollie |
| To samo, a przy flicku przesunięcie w lewo / w prawo | Kickflip / heelflip |
| Przesunięcie w lewo / w prawo na tailu, potem flick prosto | Pop shuvit / FS shuvit |
| Przesunięcie na tailu i przy flicku | Varial kickflip, hardflip, varial heelflip, inward heelflip |
| Jak wyżej, z mocnym przesunięciem na tailu | Triki 360 |
| Przechył do przodu, potem flick do tyłu | Nollie |
| Przytrzymany przechył na przeszkodzie | Grind lub slide, zależnie od pozycji |
| Przytrzymany przechył podczas jazdy | Manual |
| Przesunięcie w bok podczas jazdy | Skręt |
| Powrót na płasko | Lądowanie |
| Telefon pionowo | Pauza |
| Potrząśnięcie w menu lub pauzie | Przełączenie między flatem a streetem |

## Spoty

Flat z trenerem trików, potem LA, Philly i SF. Dwa spoty w SF to zjazdy ulicami.

## Ograniczenia

- Safari na iPhonie nie udostępnia stronom wibracji. Zastępuje je niski dźwięk z głośnika.
- Progi gestów są dobrane na symulowanym czujniku. Są zebrane w stałej `TH` w `index.html`.
- Adres z `#test` udostępnia w konsoli obiekt `T` do testów.
