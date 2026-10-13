<!-- Текстовая выгрузка из "Prosjektplan CRM-system.docx" (нюношк) для агентов. Источник истины — сам .docx. Выгружено 2026-10-12. -->

Prosjektplan: Utvikling av eige CRM-system

Dato: Oktober 2026
Dokumenttype: Teknisk prosjektplan, kompleksitetsanalyse og kostnadsoverslag
Formål: Kartleggje framgangsmåte, arbeidspakkar, teknisk arkitektur, kompleksitet og kostnader for å utvikle eit skreddarsydd CRM-system frå botnen ved hjelp av moderne utviklingsverktøy og AI.

1. Målsetting og framgangsmåte

Føremålet med prosjektet er å byggje eit heilskapleg, skreddarsydd CRM- og samhandlingssystem tilpassa teamet sine faktiske arbeidsprosessar: rådgiving, søknadshandtering, arrangementsadministrasjon og partnaroppfølging. Systemet skal erstatte fragmenterte enkeltløysingar («lappeteppet») og samle all kontaktinformasjon, dialog og saksgang på éin felles plattform.

Teknisk arkitektur og metodikk

Prosjektet nyttar moderne webteknologi kombinert med AI-assistert koding (t.d. Cursor / Lovable / Claude 3.5 Sonnet / GPT-4o) for å akselerere utviklingstakta:

- Frontend: Next.js (React) med Tailwind CSS og Shadcn/UI for rask bygging av eit responsivt brukargrensesnitt.

- Backend og database: Supabase (forvalta PostgreSQL med innebygd autentisering, Row Level Security og sanntidsdata).

- E-postinfrastruktur: Resend / Sendgrid API for utsending, malar og sporing av opnings- og klikkratar.

- Kalendersamhandling: Cal.com API eller direkte Microsoft Graph API mot Microsoft 365 (Outlook).

- Digital signering: Signicat eller Scrive API for sikker BankID-signering.

- Offentlege register: Ope API mot Enhetsregisteret i Brønnøysund for automatisk henting av føretaksdata.

2. Analyse av spesifikke ynskjer: Kompleksitet og kostnad

Basert på den interne behovskartlegginga er kvart einskild ønske vurdert ut frå teknisk kompleksitet, utviklingstid (med AI-støtte) og direkte driftskostnader:

| Funksjon / Ynske | Teknisk kompleksitet | Estimert tidsbruk (AI-koding) | Månads-/driftskostnad | Teknisk løysing / Merknad |
| 1. Nettskjema (innbyggbare) | Låg | 10 – 15 timar | 0 kr (inkl. i hosting) | Dynamiske skjema som kan byggjast inn på Squarespace via iframe/embed. Data går rett i databasen. |
| 2. Kontaktlister og segmentering | Låg–Middels | 15 – 20 timar | 0 kr (databasekostnad) | Felles tabellar for personar og føretak med fleirdimensjonal filtrering (bransje, kommune, fase). |
| 3. E-postar med sporing (tracking) | Middels | 15 – 25 timar | ca. 250 – 500 kr/mnd | Resend eller Sendgrid webhook-handtering for opningsrate, klikk og uleverte e-postar. |
| 4. Digital signering | Middels–Høg | 20 – 35 timar | 10 – 25 kr per signatur | API-integrasjon mot Signicat/Scrive med BankID. Krev sikker handtering av signeringsstatus og PDF-lagring. |
| 5. E-postmalar (templates) | Låg | 8 – 14 timar | 0 kr | Reaktiv mal-byggjar (React Email) der tilsette kan velje standardtekstar med dynamiske flettefelt. |
| 6. Automatisk svar på søknader | Låg | 6 – 10 timar | 0 kr | Database-triggere (webhooks) som sender automatisk kvittering og saksnummer når skjema vert sendt inn. |
| 7. Historikk / sentral aktivitetslogg | Middels | 20 – 30 timar | 0 kr | Tidslinje på selskap- og personkort som samlar møtenotat, e-postsendingar, statusendringar og oppgåver. |
| 8. Møtebooking (eksterne inn i intern kalender) | Høg | 35 – 55 timar | ca. 150 kr/brukar/mnd (Cal.com) | Kalendersynk mot Microsoft 365 / Outlook for 8 personar. Utfordrande å byggje frå botnen; bør nytte Cal.com API. |
| 9. Evaluering etter konferansar | Låg | 10 – 15 timar | 0 kr | Automatisk tidsutløyst utsending (t.d. 2 timar etter arrangementsslutt) med enkelt svarformular og aggregering. |
| 10. Digitalisering av faste søknadsprosessar | Middels–Høg | 30 – 45 timar | 0 kr | Strukturert søknadsskjema, vurderingsmatrise for rådgivarar/jury, fasestyring og tildelingslogikk. |
| 11. Påmelding til konferansar og kurs | Middels | 18 – 28 timar | 0 kr (evt. transaksjonsgebyr ved betaling) | Påmeldingsskjema med deltakaravgrensing, ventelister, automatisk deltakarliste og namnelappeliste. |
| 12. Selskapsregister (Brønnøysund) | Låg | 8 – 12 timar | 0 kr (ope API) | Automatisk utfylling av firmanamn, org.nr, adresse, næringskode og roller ved tasting av namn/org.nr. |

3. Prosjektplan: Gjennomføring i 6 Arbeidspakkar

Utviklingsløpet er delt inn i seks logiske modular som sikrar at ein har eit fungerande minimumsprodukt (MVP) tidleg i prosessen.

Arbeidspakke 1: Datamodell, arkitektur og tilgangsstyring (Grunnmuren)

- Fokus: Etablere ein robust og sikker datastruktur.

- Innhald:

  - Konfigurere Supabase-prosjekt med PostgreSQL og migreringar.

  - Relasjonell datamodell: Selskap ↔ Kontaktar ↔ Søknader/Saker ↔ Arrangement ↔ Aktivitetslogg.

  - Rollebasert tilgang (Admin, Rådgivar, Innsyn/Jury).

  - GDPR-reglar: samtykkelogg, struktur for sikker sletting og anonymisering.

- Tidsbruk: 25 – 35 timar.

- Kostnad: Supabase Pro (~300 kr/mnd).

Arbeidspakke 2: Kjerne-CRM, B2B-struktur og kontaktregister

- Fokus: Den daglege arbeidsflata for teamet.

- Innhald:

  - Utvikling av hovuddashboard med oversikt over aktive saker og oppgåver.

  - Selskapskort og personkort med redigerbare felt, tags (kommune, bransje, fase) og relasjonar.

  - Integrasjon mot Brønnøysundregistra sitt opne API for automatisk innhenting av selskapsdata.

  - Fleirdimensjonalt søk, filtrering og eksport til CSV/Excel.

- Tidsbruk: 35 – 50 timar.

- Kostnad: Vercel Hosting (~250 kr/mnd).

Arbeidspakke 3: Skjema, arrangement og evalueringsmotor

- Fokus: Automatisert inntak av data frå nettsida og eksterne deltakarar.

- Innhald:

  - Skjemagenerator: Generering av skjema som kan byggjast inn (embed) direkte i Squarespace.

  - Påmeldingssystem for konferansar med deltakargrense, bekreftings-e-post og deltakarliste.

  - Automatisk oppretting av nye kontaktar i CRM-et ved skjemainnsending (hindrar duplikat basert på e-post).

  - Evalueringsmodul: Tidsutløyst utsending av spørjeskjema etter fullført arrangement med grafisk rapport over svara.

- Tidsbruk: 30 – 45 timar.

- Kostnad: 0 kr i ekstra lisensar.

Arbeidspakke 4: E-postmotor, malar og sporing

- Fokus: Effektiv og profesjonell utgåande kommunikasjon.

- Innhald:

  - Integrasjon av Resend / Sendgrid e-post-API med domeneautentisering (SPF, DKIM, DMARC).

  - Oppsett av e-postmalar (templates) for faste svar, invitasjonar og tildelingar.

  - Sporingslogg på person- og selskapsnivå (kven opna e-posten, kva lenkjer vart trykt på).

  - Automatiserte svarmeldingar og kvitteringar ved mottak av henvendingar/søknader.

- Tidsbruk: 25 – 35 timar.

- Kostnad: ca. 300 – 500 kr/mnd (avhengig av e-postvolum).

Arbeidspakke 5: Kritiske integrasjonar (M365-kalender og BankID-signering)

- Fokus: Sømlaus samhandling med interne kalendrar og juridisk bindande avtalar.

- Innhald:

  - Integrasjon av booking-motor (t.d. Cal.com API kopla til dei 8 Microsoft 365 / Outlook-kontoane). Eksterne kan velje ledig tid direkte basert på rådgivaren sin kalender.

  - Integrasjon mot signerings-API (Signicat eller Scrive):

    - Sende avtaledokument direkte frå CRM-et til signering.

    - Innhenting av BankID-signatur.

    - Automatisk arkivering av signert PDF på selskapskortet.

- Tidsbruk: 45 – 65 timar (arbeidspakken med høgast teknisk kompleksitet).

- Kostnad: Signering (~15–20 kr per signatur) + Cal.com Team-lisensar (ca. 1 200 kr/mnd for 8 brukarar).

Arbeidspakke 6: Søknadsprosess, fasestyring (Kanban) og AI-assistanse

- Fokus: Rettleidd og effektiv saksbehandling av gründer- og bedriftssøknader.

- Innhald:

  - Kanban-tavle for søknads- og rådgivingsløp (t.d. Ny søknad → Under vurdering → Rådgiving fase 1 → Avslutta/Alumni).

  - Internt scorings- og vurderingsskjema for rådgivarar og jury.

  - AI-støtta søknadsscreening (OpenAI/Anthropic API): Automatisk samandrag av forretningsidé, uttrekk av nøkkeltal og framlegg til bransjekategori.

  - AI-notatassistent: Konvertere uformelle møtenotat til strukturerte aksjonspunkt på kunden.

- Tidsbruk: 30 – 45 timar.

- Kostnad: API-forbruk for LLM (ca. 300 – 600 kr/mnd).

4. Samla ressurs- og kostnadskalkyle

Tidsestimat og gjennomføringsfart

- Total utviklingstid: 200 – 275 timar.

- Framdrift ved ulike ressursmodellar:

  - Modell A (Eigen tilsett, 20 % stilling / 1 dag per veke): ca. 6 – 8 månader til full lansering.

  - Modell B (Dedikert intern sprint, 50 % stilling): ca. 2,5 – 3,5 månader.

  - Modell C (Innleigd AI-utviklar på timebasis): ca. 6 – 8 veker.

Økonomisk overblikk

- Etableringskostnad (Utvikling):

  - Internt tidsforbruk: 200 – 275 timar (tilsvarer ca. 180 000 – 260 000 kr i alternativkostnad for intern arbeidskraft).

  - Innleigd bistand (dersom ekstern koding vert nytta): ca. 150 000 – 250 000 kr eks. mva.

- Faste månadlege driftskostnader (for 8 brukarar):

  - Database og infrastruktur (Supabase Pro): ca. 300 kr/mnd

  - Frontend hosting og domene (Vercel Pro): ca. 250 kr/mnd

  - E-postinfrastruktur (Resend): ca. 350 kr/mnd

  - Kalenderbooking-API (Cal.com Team for 8 brukarar): ca. 1 200 kr/mnd

  - AI-prosessering (OpenAI/Anthropic API-tokens): ca. 400 kr/mnd

  - Digital BankID-signering (volumbasert, ca. 25 stk/mnd): ca. 450 kr/mnd

  - Totale faste driftskostnader: ca. 2 950 kr/mnd (ca. 35 400 kr/år).

5. Kritiske føresetnader, risiko og vedlikehald

Ved å velje eigenutvikling framfor standardhylle-CRM tek organisasjonen på seg rolla som systemeigar. Dette krev medvit rundt følgjande punkt:

- Vedlikehald og feilretting:

  - Det finst inga ekstern supportline. Dersom eit API vert oppdatert (t.d. endringar i Microsoft 365, BankID eller Brønnøysund), må eigne krefter oppdatere koden.

  - Ein bør budsjettere med 4 – 8 timar per månad til løpande vedlikehald, feilretting og småjusteringar etter lansering.

- Sikkerheit og GDPR-etterleving:

  - Sidan systemet skal handtere forretningsplanar, søknader og personopplysningar, må sikkerheitsrutinar (tofaktorautentisering, kryptering ved lagring og overføring) vere nøye testa før produksjonssetting.

- Suksesskriterium for implementering:

  - Systemet må byggjast stegvis: Lanser Arbeidspakke 1, 2 og 3 først for å få på plass kontaktregister og nettskjema, og bygg deretter på med kalender, signering og AI-automatisering.

