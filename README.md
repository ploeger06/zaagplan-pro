# Zaagplan Pro

Zaaglijsten, verstekberekeningen en eigen voorraad. Geen Raspberry Pi of server nodig.

## Website
Open [Zaagplan Pro](https://ploeger06.github.io/zaagplan-pro/). De site werkt op laptop, telefoon en tablet.

## Windows-app installeren (.exe)
1. Open de [nieuwste Windows-release](https://github.com/ploeger06/zaagplan-pro/releases/latest).
2. Download **Zaagplan-Pro-Windows.exe** onder Assets.
3. Open het bestand op een Windows 64-bit laptop en volg de installatie.
4. Start Zaagplan Pro via het bureaublad of het Startmenu. Internet is daarna niet nodig.

Het installatiebestand is niet commercieel digitaal ondertekend. Controleer de herkomst als Windows een waarschuwing toont.

## Gebruik
- Alle lengtes in mm; 90° is een rechte zaagsnede.
- Vul de grootste lengte van elk zaagstuk in. Passende verstekken kunnen een zaagsnede delen.
- Voeg eigen voorraadlengtes toe om materiaal te besparen.
- Exporteer naar Excel (.xlsx), PDF, JPG of CSV met Download.
- Invoer blijft lokaal; apparaten synchroniseren niet automatisch.

## Updates en bouwen (voor beheerder)
De Windows EXE wordt automatisch gebouwd bij wijzigingen in de appbestanden op main. Volg de status in [Actions](https://github.com/ploeger06/zaagplan-pro/actions). Bij een succesvolle bouw staat het nieuwe installatiebestand bij Releases.
De workflow kan ook handmatig worden gestart via Actions > Bouw Windows EXE > Run workflow.
Voor de website: GitHub Pages gebruikt main, / (root); verhoog de cacheversie in sw.js bij wijzigingen in webbestanden.
