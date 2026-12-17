# THH Team 16 – Lagappen

Lagets egen app för **spelare (idolkort)**, **matcher** och **kallelser/lagbygge**, som en egen app i Microsoft Teams (ikon i vänsterspalten).
Data ligger kvar i lagets **SharePoint-listor** – appen läser och skriver dem via Microsoft Graph med den
inloggade ledarens egna rättigheter. Ingen Power Apps-licens och ingen egen server behövs.

## Kom igång lokalt

```bash
npm install
npm run dev
```

Utan `.env.local` körs appen med påhittad testdata (märkt "Testdata" uppe till höger).

## Struktur

| Fil | Vad |
|---|---|
| `src/config.ts` | Listnamn och **kolumnmappning** (avstämd mot Power Appens listor) |
| `src/auth.ts` | Inloggning: Nested App Authentication i Teams, popup i vanlig webbläsare |
| `src/data/graph.ts` | SharePoint-listor via Graph + mejlutskick |
| `src/data/mock.ts` | Testdata |
| `src/views/Players.tsx` | Spelare som idolkort |
| `src/views/Matches.tsx` | Matchlista, ny/ändra match |
| `src/views/TeamBuilder.tsx` | Lagbygge (dra-och-släpp, "Fördela jämnt") och kallelse |
| `src/teamBalance.ts` | Algoritmen för jämna lag (målvakter, positioner, nivå) |
| `teams/` | Teams-manifest och ikoner |

## Koppla till tenanten

1. **App-registrering i Entra ID** (Microsoft Entra admin center → App registrations → New):
   - Plattform **Single-page application** med redirect-URI:er:
     - `https://<appens-adress>/` (t.ex. GitHub Pages-adressen)
     - `brk-multihub://<appens-domän>` (krävs för inloggning inne i Teams, NAA)
     - `http://localhost:5173/` (utveckling)
   - API-behörigheter (Microsoft Graph, *delegated*): `User.Read`, `Sites.ReadWrite.All`, `Mail.Send`.
     Godkänn med administratörsmedgivande. (Vill man snäva in kan `Sites.Selected` användas.)
2. Skapa `.env.local` från `.env.example` med tenant-id, client-id och webbplatsen där listorna ligger.
3. Listnamn och interna kolumnnamn står i `src/config.ts` och är hämtade ur exporten av Power Appen.

## Datamodell i SharePoint (samma som Power Appen)

| Lista | Används till |
|---|---|
| **Team 16 Spelare** | Spelarna. `Title` = hela namnet, nivå från *Nivå överlag* (annars snittet av de fyra nivåerna), vårdnadshavare = *Förälder 1/2 e-post*, *Slutat* döljer spelaren (likaså namn som innehåller "(17"). Appen uppdaterar *Antal kallelser* / *Antal matcher* precis som Power Appen gjorde. |
| **Matcher** | **En rad per spelare och match.** En match = alla rader med samma `Title` (motståndaren) och *Datum*. *Svarat* Ja/Reserv = med i laget, Nej = kan inte. |
| **Motståndare** | Namnförslag och logga i matchlistan. |
| **THH Cup_1** | Används inte av den här appen ännu (cupanmälan, gruppindelning och spelschema finns kvar i Power Appen). |

Saknas i listorna idag, och sparas därför inte: position (alla visas som forwards), vilket lag en spelare
är uttagen i (Lag 1/Lag 2), samt matchens typ, samlingstid, plats och info. Skapa en kolumn och fyll i
dess interna namn i `src/config.ts` (fälten som står `null`), så börjar appen läsa och spara den.

## Publicera

Appen ligger på **Azure Static Web Apps** (gratisnivån räcker). GitHub Actions bygger och publicerar
automatiskt vid varje push till `main` (`.github/workflows/azure-static-web-apps.yml`).

**Snabbast:** öppna [Azure Cloud Shell](https://shell.azure.com) (Bash) som global administratör och kör
```bash
gh auth login
gh repo clone thh-hockey/team16-lagappen && cd team16-lagappen && git checkout claude/stam-av-sharepoint-kolumner
bash scripts/azure-setup.sh
```
Skriptet skapar app-registreringen, Static Web App-resursen, GitHub-secret/variabler och Teams-paketet.

Engångsinställning för hand:
1. Azure-portalen → *Skapa en resurs* → *Static Web App*. Plan **Free**, region **West Europe**,
   distributionskälla **Other** (arbetsflödet finns redan i repot – välj inte GitHub, då skapas ett till).
2. Öppna resursen → *Hantera distributionstoken* → kopiera token.
3. GitHub → repot → *Settings* → *Secrets and variables* → *Actions*:
   - *Secrets*: `AZURE_STATIC_WEB_APPS_API_TOKEN` = token från steg 2
   - *Variables*: `VITE_TENANT_ID`, `VITE_CLIENT_ID`, `VITE_SP_SITE` (samma värden som i `.env.local`)
4. Kör arbetsflödet (*Actions* → *Publicera till Azure Static Web Apps* → *Run workflow*) eller pusha till `main`.
5. Appens adress står på resursens översiktssida (`https://<namn>.azurestaticapps.net/`). Lägg till den
   som redirect-URI i app-registreringen, plus `brk-multihub://<namn>.azurestaticapps.net`.

### Som Teams-app i vänsterspalten

Appen är en *personlig app* (`staticTabs`) med flikarna Matcher och Spelare – den hamnar i Teams
vänsterspalt och kan fästas där. Den läggs inte som flik i en kanal eller chatt.

1. Lägg upp `dist/` på en https-adress (se ovan) och lägg till adressen som redirect-URI
   i app-registreringen, plus `brk-multihub://<domänen>`.
2. Bygg paketet:
   ```bash
   APP_URL=https://<appens-adress>/ npm run teams:package
   ```
   → `teams/build/THH-Lagappen.zip`
3. Ladda upp zip-filen: Teams administrationscenter → *Teams-appar* → *Hantera appar* → *Ladda upp ny app*
   (eller i Teams: *Appar* → *Hantera dina appar* → *Ladda upp en app*, om anpassade appar är tillåtna).
4. Fäst ikonen: högerklicka på appen i vänsterspalten → *Fäst*. För alla i laget: administrationscenter →
   *Teams-appar* → *Konfigurationsprinciper* → lägg till appen under *Fästa appar*.

Vid en ny version: höj `version` i `teams/manifest.json`, bygg paketet och ladda upp det igen.
`id` i manifestet ska aldrig ändras – då blir det en ny app.

## Power Automate-flöden

- Flöden som startar på ändringar i SharePoint-listorna fungerar oförändrat.
- Av de exporterade flödena berörs inget av bytet: *THH Team 16 födelsedag* körs på schema varje morgon
  och *Record form responses in SharePoint* startar på svar i Microsoft Forms.
- Flöden som startades från Power Appen (utlösaren *Power Apps (V2)*) görs om till att starta på
  *När ett objekt skapas* i en lista som appen skriver till – undvik *HTTP-begäran*, den kräver premium.
