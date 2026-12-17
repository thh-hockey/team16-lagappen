# THH Team 16 – Lagappen

Lagets egen app för **spelare (idolkort)**, **matcher** och **kallelser/lagbygge**, som flik i Microsoft Teams.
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

- `npm run build` → mappen `dist/` kan läggas på GitHub Pages eller Azure Static Web Apps (gratisnivå).
- Teams: fyll i `{{...}}` i `teams/manifest.json`, zippa `manifest.json`, `color.png`, `outline.png`
  och ladda upp i Teams administrationscenter (eller "Ladda upp en anpassad app" om det är tillåtet).

## Power Automate-flöden

- Flöden som startar på ändringar i SharePoint-listorna fungerar oförändrat.
- Av de exporterade flödena berörs inget av bytet: *THH Team 16 födelsedag* körs på schema varje morgon
  och *Record form responses in SharePoint* startar på svar i Microsoft Forms.
- Flöden som startades från Power Appen (utlösaren *Power Apps (V2)*) görs om till att starta på
  *När ett objekt skapas* i en lista som appen skriver till – undvik *HTTP-begäran*, den kräver premium.
