# Webbdelen Lagappen THH Team 16 (SharePoint)

En SharePoint-webbdel (SPFx 1.24) som visar den publicerade lagappen
(https://thh-hockey.github.io/team16-lagappen/) i en ram. Den gör samma sak som Embed-webbdelen men går att lägga i
ett avsnitt med **full bredd**, och höjden kan fylla fönstret. Ingen kopia av appen ligger i SharePoint: allt som
publiceras till GitHub Pages syns direkt.

Webbdelen svarar också när appen i ramen frågar vem som är inloggad (kontots e-postadress, inga token), så att
appen kan logga in tyst med samma konto. Se *Inloggning* i huvud-README:n.

## Bygga

Kräver Node 22 (eller 24/26).

```bash
cd sharepoint-webpart
npm ci
npm run build   # → sharepoint/solution/thh-team16-lagappen.sppkg
```

## Installera

1. SharePoint administrationscenter → *Fler funktioner* → *Appar* → *Öppna* → *Ladda upp* → `thh-team16-lagappen.sppkg`.
2. Välj **Aktivera appen och lägg till den på alla webbplatser** → *Aktivera*.
3. Redigera sidan, lägg till ett avsnitt med **Hel bredd**, tryck **+** → **Lagappen THH Team 16**.
4. Pennan på webbdelen: *Fyll fönstret* (standard) eller *Fast höjd*.

Webbdelen behöver bara laddas upp igen när något i den här mappen ändras. Höj då `version` i
`config/package-solution.json` och `package.json`.
