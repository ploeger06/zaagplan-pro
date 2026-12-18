# Zaagplan Pro

Zelfstandige browserapp voor zaaglijsten. Geen Raspberry Pi of server nodig.

## Online zetten met GitHub Pages
1. Maak een public repository aan (gratis GitHub Pages).
2. Upload alle bestanden uit deze ZIP naar de hoofdmap van de repository.
3. Ga naar Settings > Pages.
4. Kies Deploy from a branch, branch main en folder / (root), en klik Save.
5. Na publicatie vind je de website-URL onder Pages.

De browser bewaart je invoer lokaal. Verschillende apparaten synchroniseren niet automatisch.
Bij schuine zaagsneden vul je de grootste lengte inclusief eventuele verstektoeslag zelf in.
De hoeken (90 graden = recht) worden opgenomen in het plan, de PDF en de CSV.

## Exporteren
Via Download kun je kiezen uit Excel (.xlsx), PDF, JPG of CSV.

## Installeren als app
- iPhone: open via Safari, kies Delen > Zet op beginscherm, schakel Open als webapp in en tik Voeg toe.
- Android: open via Chrome, kies App installeren in het menu.
- Windows: open via Chrome of Edge en kies App installeren.
- Open de app één keer met internet en controleer de melding Offline beschikbaar. Daarna kan de app ook zonder internet rekenen.
- Na een update: upload alle nieuwe bestanden naar GitHub. Verhoog VERSION in sw.js bij volgende codewijzigingen, zodat de offline bestanden vernieuwen.
- De app is een PWA (installeerbare webapp), geen App Store-app. De gegevens blijven in de browser.
