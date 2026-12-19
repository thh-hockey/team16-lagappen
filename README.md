# THH Team 16

Lagets egen app med **startsida** (nästa match, födelsedagar, A-lagets nästa hemmamatch, status i laget), **spelare (idolkort)**, **matcher** och **kallelser/lagbygge**, som en egen app i Microsoft Teams (ikon i vänsterspalten).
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
| `src/auth.ts` | Inloggning (SSO): Nested App Authentication i Teams, tyst inloggning eller omdirigering i webbläsaren |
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
     - `https://thh-hockey.github.io/team16-lagappen/`
     - `brk-multihub://thh-hockey.github.io` (krävs för inloggning inne i Teams, NAA)
     - `http://localhost:5173/` (utveckling)
   - API-behörigheter (Microsoft Graph, *delegated*): `User.Read`, `Sites.ReadWrite.All`, `Mail.Send`.
     Godkänn med administratörsmedgivande. (Vill man snäva in kan `Sites.Selected` användas.)
   - **Bara för lagledningen:** *Enterprise applications* → appen → *Properties* → *Assignment required* = **Ja**,
     och lägg till ledarna under *Users and groups*. Andra konton i tenanten kan då inte logga in.
     Koden är publik, men data visas bara efter inloggning och ligger kvar i SharePoint med listornas behörigheter.
2. Skapa `.env.local` från `.env.example` med tenant-id, client-id och webbplatsen där listorna ligger.
3. Listnamn och interna kolumnnamn står i `src/config.ts` och är hämtade ur exporten av Power Appen.

## Datamodell i SharePoint (samma som Power Appen)

| Lista | Används till |
|---|---|
| **Team 16 Spelare** | Spelarna. `Title` = hela namnet, nivå från *Nivå överlag* (annars snittet av de fyra nivåerna), vårdnadshavare = *Förälder 1/2 e-post*, *Slutat* döljer spelaren (likaså namn som innehåller "(17"). Appen uppdaterar *Antal kallelser* / *Antal matcher* precis som Power Appen gjorde. |
| **Matcher** | **En rad per spelare och match.** En match = alla rader med samma `Title` (motståndaren i seriematch, annars platsen/arrangören) och *Datum*. *Svarat* Ja/Reserv = med i laget, Nej = tackat nej (räknas ändå som kallelse). Varje rad är alltså en kallelse – fliken **Statistik** räknar kallad, spelat och tackat nej per spelare ur listan. Tillagda textkolumner: **Lag** (t.ex. "Lag 1 · Svår" – lag och svårighetsgrad) och **Typ** (Poolspel/Seriematch/Träningsmatch/Cup). |
| **Motståndare** | Namnförslag och logga i matchlistan. |
| **THH Cup_1** | Används inte av den här appen ännu (cupanmälan, gruppindelning och spelschema finns kvar i Power Appen). |

Kolumnen *position* (Målvakt/Utespelare) läses för målvakter och lagbygge. Kortets baksida visar nivåer,
kontrakt, födelsedag, tröja och vårdnadshavare.

Saknas i listorna idag, och sparas därför inte: vilket lag en spelare
är uttagen i (Lag 1/Lag 2), samt matchens typ, samlingstid, plats och info. Skapa en kolumn och fyll i
dess interna namn i `src/config.ts` (fälten som står `null`), så börjar appen läsa och spara den.

## Roller och behörighet

Appen har tre roller. Rollen kommer från **approller** i app-registreringen och följer med i inloggningen.

| Roll (värde i Entra) | Ser | Kan ändra |
|---|---|---|
| **Isledare** | Allt, även spelarnas nivåer | Allt, även nivåerna |
| **Ledare** | Allt utom nivåerna | Spelare, matcher, uttagningar och kallelser |
| **Foralder** | Spelare (namn, nummer, bild, position, födelsedag), matcher och lagindelningar | Inget |

Den som inte har någon roll räknas som **förälder**. Tilldela därför dig själv och övriga ledare en roll innan
den här versionen tas i bruk.

**Så här sätter du upp det (en gång)** i Entra administrationscenter:
1. *Appregistreringar → appen → Approller → Skapa approll*, tre gånger:
   visningsnamn och värde `Isledare`, `Ledare` och `Foralder` (utan ö). Tillåtna medlemstyper: *Användare/grupper*.
2. *Företagsprogram → appen → Användare och grupper → Lägg till användare/grupp*: välj personer och roll.
   Grupper (t.ex. "Team 16 Isledare") kan bara väljas med Entra ID P1 – annars läggs personerna till en och en.
3. Föräldrar: *Användare → Ny användare → Bjud in extern användare* (de loggar in med sin vanliga e-post), ge dem
   rollen `Foralder` och läsrätt till SharePoint-webbplatsen (eller bara listorna Team 16 Spelare, Matcher och Motståndare).
4. Valfritt: *Företagsprogram → appen → Egenskaper → Tilldelning krävs = Ja*, så kan bara den som har en roll logga in.

Rollen läses vid inloggning – den som fått en ny roll behöver logga ut och in igen (i Teams: stäng och öppna appen).

**OBS – nivåerna döljs i appen, inte i SharePoint.** Den som har läsrätt till spelarlistan kan se nivåkolumnerna
direkt i SharePoint. Vill ni att de verkligen ska vara oåtkomliga för föräldrar behöver nivåerna flyttas till en
egen lista som bara isledarna har behörighet till.

**Lagkontrakt:** fliken *Kontrakt & tröja* i redigeringen (eller länken på kortets baksida). Spelaren läser kontraktet
med en ledare, kryssar i, skriver sitt namn och signerar; kontraktet kan mejlas till föräldrarna och tröjan markeras
som utlämnad – samma flöde och kolumner som Power Appens kontraktsskärm. Texten och versionen finns i `src/contract.ts`;
höj `CONTRACT_VERSION` när texten ändras inför ny säsong, så behöver alla signera igen.

**Mejl från lagets brevlåda:** kallelser och kontrakt skickas från `lagkontrakt@thhteam16.onmicrosoft.com` (en delad brevlåda)
(`mailFrom` i `src/config.ts`), inte från ledarens egen adress. Det kräver, en gång:
1. *Appregistreringar → appen → API-behörigheter → Lägg till → Microsoft Graph → Delegerade → `Mail.Send.Shared`*,
   och sedan *Bevilja administratörsmedgivande*.
2. *Exchange administrationscenter → Postlådor → lagkontrakt → Delegering*: lägg till ledarna under *Skicka som* och
   *Läs och hantera (Fullständig åtkomst)*. Det kan ta upp till en timme innan det gäller.

Mejl till föreningarna i vår cup (*Mejla föreningarna* och *påminnelse om betalning*) skickas i stället från cupens
delade brevlåda `thhteam16cup@thhteam16.onmicrosoft.com` (`cupMailFrom`). Ge ledarna samma *Skicka som* och
*Fullständig åtkomst* på den.

Avsändaradressen måste vara en riktig brevlåda (användare eller delad), inte adressen till en Microsoft 365-grupp eller ett
team. Alla mejl får ett svart sidhuvud med klubbmärket (`public/mail-logo.png`, inbäddad bild). Vill ni ha logon i
avsändarcirkeln för mottagare i tenanten: ladda upp den som profilbild på den delade brevlådan.

**Redigera spelare:** vänd kortet och tryck på *Ändra*. Formuläret byggs av spelarlistans kolumner, så en ny kolumn
i listan dyker upp där automatiskt. Bara ändrade fält sparas. Bild, beräknade kolumner och uppslag ändras i SharePoint.

## Vår cup

Fliken **Cup** syns bara för ledare och isledare. Föräldrar ser inte andra föreningars kontaktuppgifter eller allergier.

- **Anmälda lag** kommer från listan **THH Cup**. Den fylls av anmälningsformuläret i Forms via flödet "Recordresponses". Här bockar ni av betalningar, ändrar och lägger till föreningar och mejlar alla föreningar eller bara de som inte har betalat. Mejlen skickas som dold kopia från lagets brevlåda. Allergierna samlas i en ruta till köket.
- **Grupper och Spelschema** läses direkt från Cup-appens datafil (`data.js` i Cup-appens repo). Samma fil styr Cup-appen, så de två apparna visar alltid samma sak. Lagappen ändrar aldrig något i Cup-appen. Ändringar görs där.
- **Synk med Cup-appen** visar var listan och Cup-appen skiljer sig åt: föreningar som saknas, antal lag, nivå per lag och antal spelare.
- Grupper och schema går att skriva ut eller spara som PDF.

Adressen till datafilen kan ändras med `VITE_CUP_DATA`.

### Andra cuper

Under **Cup → Andra cuper** lägger ledarna in cuper som laget åker på. Varje cup har namn, arrangör, datum, plats, länk till inbjudan, sista anmälningsdag, avgift, antal lag och nivå, status (*Intresse → Anmäld → Bekräftad*, eller *Avböjd*) och betalat.

- Startsidan visar ledarna när sista anmälningsdag närmar sig (inom 30 dagar) och vilka anmälda cuper som inte är betalda.
- **Ta ut lag** på en anmäld cup öppnar eller skapar en match av typen Cup med cupens namn och datum. Uttagningen kommer då med i statistiken: filtrera på *Cup* för att se vem som fått åka på cuper. Typen sparas bara om listan Matcher har kolumnen **Typ**.

Listan **Cuper** skapas för hand på samma webbplats som spelarlistan. Appen hittar kolumnerna på visningsnamnen. Finns inte listan visar appen samma instruktion.

| Kolumn | Typ |
|---|---|
| Title | finns redan: cupens namn |
| Arrangör | En rad text |
| Datum | Datum (bara datum) |
| Slutdatum | Datum (bara datum) |
| Plats | En rad text |
| Länk | Hyperlänk |
| Sista anmälan | Datum (bara datum) |
| Avgift | En rad text |
| Antal lag | Tal |
| Nivå | En rad text |
| Status | Val: Intresse, Anmäld, Bekräftad, Avböjd |
| Betalat | Ja/Nej |
| Anteckningar | Flera rader text |

## Vår cup – avgifter och påminnelse om betalning

Under **Cup → THH Team 16 Cup** syns avgiften på varje förening och fliken **Ekonomi** visar totalt, inbetalt och kvar att få in. Avgiften räknas som i anmälningsflödet (`config.cupPayment`): lagavgift efter antal lag, per spelare och per ledare utöver två per lag. Vi själva (THH) är arrangör och räknas inte med.

Knappen **Skicka påminnelse om betalning** skickar ett personligt mejl per förening som inte har betalat, i samma stil som välkomstmejlet, med belopp, Swish-QR-kod (belopp och meddelande förifyllda) och kontonummer. **Testmejl till mig** skickar en förenings mejl till den inloggade först.

Betaluppgifterna ligger inte i koden. Lägg in dem under *Settings → Secrets and variables → Actions → Variables*: `VITE_CUP_SWISH` (Swishnummer), `VITE_CUP_CLEARING` och `VITE_CUP_ACCOUNT`, och publicera igen. Saknas de utelämnas den delen i mejlet. De hamnar i den publicerade appen, men inte i repot.

## Admin – skapa listor

Sidan **Admin** syns bara för den som har approllen **Admin** (Entra → Appregistreringar → Approller, tilldelas under Företagsprogram → Användare och grupper). Den visar vilka listor och kolumner appen behöver (Cuper, Närvaro och kolumnerna Lag och Typ i Matcher) och skapar det som saknas med ett klick. Definitionerna finns i `src/listSetup.ts` – nya listor läggs till där.

Att skapa listor kräver behörigheten **Sites.Manage.All** (Microsoft Graph, delegerad) på appregistreringen, och att den inloggade är ägare av SharePoint-webbplatsen. Behörigheten begärs bara när man trycker på knappen på Admin-sidan, inte vid vanlig inloggning. Versionshanteringen i Närvaro kan inte stängas av härifrån – sidan länkar till listans inställningar.

## Inne nu

Uppe till höger ser ledare och isledare runda profilbilder på vilka andra ledare som har appen öppen just nu (den egna bilden längst till höger är profilmenyn med Logga ut), som i Microsoft 365. Håller man muspekaren över en bild ser man namn och e-post, och klickar man får man hela listan. Föräldrar varken syns eller ser rutan.

Varje öppen app uppdaterar sin rad i listan **Närvaro** en gång i minuten, och bara när fliken syns. De som har uppdaterat sin rad de senaste 3 minuterna räknas som "inne nu".

Det här behöver ställas in en gång:
1. Skapa listan **Närvaro** på samma webbplats som spelarlistan. Lägg till kolumnerna **Namn** och **Epost**, båda av typen "En rad text". Title används för användarens id.
2. Under listans inställningar → Versionsinställningar: välj **ingen versionshantering**. Annars sparas en ny version varje minut.
3. Appregistreringen i Entra → API-behörigheter → Lägg till → Microsoft Graph → Delegerade → **User.ReadBasic.All**. Bevilja sedan administratörsmedgivande. Behörigheten behövs för att visa de andras profilbilder.

Finns inte listan visas ingenting. Den som saknar profilbild får sina initialer i en färgad cirkel.

## Inloggning (SSO)

Den som redan är inloggad med sitt Entra-konto ska inte behöva logga in igen:
- **I Teams** ger Teams appen inloggningen direkt (Nested App Authentication), med den inloggades konto.
- **I webbläsaren** provar appen först en tyst inloggning med den Entra-session som redan finns (t.ex. från Outlook på webben eller SharePoint). Safari blockerar det, men har man loggat in i appen tidigare skickas man automatiskt via Microsofts inloggning och tillbaka – med en befintlig session utan att skriva något. Annars visas knappen *Logga in*, som också går via Microsofts inloggning i samma fönster (inga popupfönster, fungerar på iPhone och från hemskärmen).
- **Inbäddad i SharePoint med webbdelen *Lagappen THH Team 16*** hämtar webbdelen inloggningen åt appen med
  SharePoints egen inloggning – helt tyst, även i Teams på Mac och i mobilen. Kräver engångsinställningen under
  *SharePoint-webbdelen: tyst inloggning* nedan. Utan den används sätten i nästa punkt.
- **Inbäddad i SharePoint** utan godkänd webbdel (intranätets startsida, även i Viva Connections i Teams) frågar appen webbdelen
  *Lagappen THH Team 16* vem som är inloggad och provar en tyst inloggning med det kontot. Det går i Edge och
  Chrome och i Teams på Windows. Safari, iPhone och Teams på Mac blockerar inloggningscookies i ramar – där visas
  *Logga in*, som öppnar ett popupfönster (via `popup-relay.html`, eftersom ramen och popupen annars inte når
  varandra). Med en befintlig Microsoft-session räcker det att trycka *Fortsätt*; inget lösenord. Går popupen inte
  att öppna visas en länk för att öppna appen i ett eget fönster. Webbdelen finns i `sharepoint-webpart/`.
- Inloggningen sparas i webbläsaren (localStorage), så den gäller i nya flikar och nästa gång appen öppnas.
  Inbäddad sparas den för sig (webbläsare håller en inbäddad sidas lagring åtskild).

Inget extra behöver ställas in i Entra – samma omdirigerings-URI som förut används.

### SharePoint-webbdelen: tyst inloggning

Görs en gång, av en administratör:

1. **Entra:** *Appregistreringar → appen → Exponera ett API*. Sätt *Program-ID-URI* till förslaget
   `api://<klient-id>` och lägg till omfånget **`access_as_user`** (*Administratörer och användare*). Appens token
   för det API:t bär approllerna, och *Assignment required* gäller fortfarande: den som inte är tillagd får ingen inloggning.
2. Appregistreringens **visningsnamn** måste vara `THH Lagappen` (det namnet står i webbdelens behörighetsbegäran,
   `sharepoint-webpart/config/package-solution.json`). Heter den något annat: ändra där och bygg om.
3. Ladda upp `thh-team16-lagappen.sppkg` (version 1.2 eller senare) i appkatalogen.
4. *SharePoint administrationscenter → Avancerat → API-åtkomst*: godkänn de väntande begärandena från
   *thh-team16-lagappen-webpart* (Microsoft Graph: User.Read, User.ReadBasic.All, Sites.ReadWrite.All, Mail.Send,
   Mail.Send.Shared samt THH Lagappen: access_as_user).

**Observera:** behörigheter som godkänns under API-åtkomst gäller alla SharePoint-webbdelar (SPFx) i organisationen,
inte bara den här. Installera därför bara webbdelar ni litar på. Webbdelen lämnar bara ut token till
`https://thh-hockey.github.io`, oavsett vilken adress som står i dess inställningar. Admin-sidans *Skapa listor*
(Sites.Manage.All) fungerar inte i SharePoint-ramen – använd Teams-appen eller webbläsaren för det.

## Publicera

Appen ligger på **GitHub Pages**: https://thh-hockey.github.io/team16-lagappen/
GitHub Actions bygger och publicerar automatiskt vid varje push till `main` (`.github/workflows/pages.yml`) och varje morgon.
Morgonkörningen hämtar A-lagets spelschema och tabelläge från stats.swehockey.se (`scripts/a-lag.mjs` → `public/a-lag.json`),
som startsidan visar. Ny säsong eller serie: ändra serie-id:t (`A_LAG_SERIER`, standard `21041` = Hockeyettan Södra) i skriptet.
Appen kan läggas till på hemskärmen (Safari: Dela → Lägg till på hemskärmen; Chrome/Edge: Installera) och får då klubbloggan som ikon.
Samma körning bygger Teams-paketet – ladda ner det under körningens *Artifacts* (`THH-Team16-teams`).

Inställningar (en gång):
- *Settings → Pages*: källa **GitHub Actions**.
- *Settings → Secrets and variables → Actions → Variables*: `VITE_TENANT_ID`, `VITE_CLIENT_ID`, `VITE_SP_SITE`
  (samma värden som i `.env.local` – inga hemligheter).
- I app-registreringen: redirect-URI `https://thh-hockey.github.io/team16-lagappen/` och
  `brk-multihub://thh-hockey.github.io`.

### Som Teams-app i vänsterspalten

Appen är en *personlig app* (`staticTabs`) med flikarna Matcher och Spelare – den hamnar i Teams
vänsterspalt och kan fästas där. Den läggs inte som flik i en kanal eller chatt.

1. Publicera appen (se ovan).
2. Hämta paketet från publiceringskörningens *Artifacts*, eller bygg det själv:
   ```bash
   APP_URL=https://thh-hockey.github.io/team16-lagappen/ npm run teams:package
   ```
   → `teams/build/THH-Team16.zip`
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
