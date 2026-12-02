# Backlog de întărire (producție și robustețe)

> Rezultatul comparației dintre cheat-sheet-urile din `D:\Downloads\Vineer` (Backend, System Design, Docker, Networking, AI Engineering) și starea proiectului, la 2026-12-02. Nu face parte din MVP: sunt lucruri de făcut înainte de deploy sau când datele cresc. Se bifează pe parcurs; deciziile luate merg în [decisions.md](decisions.md).

## Ce e deja bine (nu se atinge)

- Monolit modular (Core) plus servicii separate doar cu motiv (Integrations, Notifications, Storage), în spatele gateway-ului.
- Autorizare la fiecare cerere (`WorkspaceAccess` / `ClientAccess` / `CallerAccess`), închis implicit, 404 pentru non-membri.
- Cookie HttpOnly + SameSite, Identity pentru parole, lockout, mesaj identic la login eșuat, reset de parolă cu token hash-uit, de unică folosință, fără enumerarea emailurilor, JWT intern de 1 minut.
- Outbox Wolverine în aceeași tranzacție, consumatori idempotenți (`DedupeKey`), retry cu backoff, dead-letter, `FOR UPDATE SKIP LOCKED` pe coada Google.
- Fișiere în object storage S3 (baza ține doar cheia), listă de extensii, limită 25 MB, SHA-256, tipul servit nu vine de la browser.
- SignalR care trimite doar „s-a schimbat ceva", datele se reîncarcă.
- OpenTelemetry (loguri, metrici, trace-uri), dashboard Aspire, `/health` pe fiecare serviciu.
- Docker Compose cu versiuni fixe, health check-uri, volume, porturi doar pe loopback, rotația logurilor.
- Secrete în `.env` / user-secrets, query-uri parametrizate (EF), validare la intrare, `23505` tradus în 409.
- Teste unit, integrare (Testcontainers), arhitectură (NetArchTest) și e2e (Playwright).

## Înainte de primul deploy

- [x] **Dockerfile-uri și CI** (2026-12-02). `backend/Dockerfile` (un singur fișier, `--build-arg PROJECT=...`, pentru Core, Integrations, Notifications, Storage și Gateway) și `frontend/Dockerfile`, ambele multi-stage, cu `USER` non-root, `.dockerignore` și tag-uri fixe; `.github/workflows/ci.yml` cu build și teste backend, lint și build frontend, și construirea celor 6 imagini. Imaginile Gateway și web au fost construite și pornite local (health 200, pagina de login 200); Core, Integrations, Notifications și Storage nu au fost construite local, doar prin același Dockerfile. **Workflow-ul nu a rulat încă pe GitHub** (nici actionlint nu a rulat, doar parsarea YAML). Rămân: rularea e2e în CI, publicarea imaginilor într-un registry și un `compose` de producție (porturile gRPC se pun prin `Kestrel__Endpoints__*`, migrațiile sunt un pas de deploy).
- [ ] **Headere de securitate.** Acum există doar `UseHttpsRedirection` în `Program.cs`. De adăugat HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy` și un CSP cu `frame-ancestors`; `next.config.ts` nu are `headers()`. La descărcarea fișierelor, verifică `nosniff` și `Content-Disposition`.
- [ ] **Rate limit pe login și register.** Acum sunt limitate doar sugestiile de conturi și resetarea parolei. Login-ul are lockout pe cont, dar nu și limită pe IP (cheie pe cont și pe IP). Depinde de reverse proxy: odată cu el, `UseForwardedHeaders` (ajută și la flag-ul `Secure` al cookie-ului în spatele unui proxy TLS).
- [ ] **Backup-uri și un restore testat.** Nimic scris despre ele. O replică nu înlocuiește un backup (copiază instant și un `DELETE` greșit).
- [ ] **TLS între servicii.** gRPC-ul intern e HTTP/2 în clar: în producție doar în rețea privată sau cu TLS.

## În cod, când ai timp

- [ ] **Concurență optimistă** (`xmin` / row version). Există doar la întâlniri. Două editări simultane ale unui livrabil, proiect sau cereri de aprobare dau „lost update"; cel mai riscant caz: clientul aprobă în timp ce un membru retrage cererea.
- [ ] **Timeout-uri pe apelurile gRPC** Core către Storage și Integrations (`Timeout` / Polly apar doar în clienții Google și în ServiceDefaults). Un serviciu blocat nu trebuie să țină threadurile ocupate. De verificat întâi dacă există deadline.
- [ ] **Paginare.** Doar mesajele au cursor. Listele de clienți, proiecte, livrabile și actualizări întorc totul; măcar un plafon de pagină (proiectele încarcă și etapele, notat deja în `decisions.md`).
- [ ] **Idempotency-Key** pe POST-urile de creare (invitații, actualizări) și buton dezactivat la trimitere. Prioritate mică.
- [ ] **Indexuri verificate cu `EXPLAIN ANALYZE`** pe query-urile fierbinți (mesaje pe proiect și dată, notificări necitite pe utilizator), după ce seed-ul are volum. Există 22 de `HasIndex`, dar nu și o verificare pe planuri.
- [ ] **Alerte pe simptome** (rata de erori, latență p99), un runbook scurt pentru fiecare alertă și reguli de logging care exclud date personale, parole și tokenuri.
- [ ] **Migrații sigure la deploy:** regula expand/contract și `CREATE INDEX CONCURRENTLY` pe tabele mari; un plan de undo pentru fiecare migrație.

## Nu acum

Redis / cache, replici, sharding, CDN propriu, Kubernetes, GraphQL, WebSockets în locul SignalR-ului. Cheat-sheet-urile însele recomandă SQL, monolit și scalare verticală mai întâi, iar MVP-ul e mult sub scara la care contează.

## Când ajunge AI-ul (după MVP)

- Conținutul venit de la clienți (mesaje, fișiere) e input nesigur pentru un model: prompt injection e riscul nr. 1 la aplicațiile cu LLM. Agentul primește doar accesul de care are nevoie și cere confirmare înainte de acțiuni riscante.
- Un RAG peste fișierele proiectului trebuie să respecte aceeași regulă de acces pe workspace și proiect ca restul API-ului (căutarea filtrează pe ce are voie să vadă apelantul, înainte de a ajunge la model).
- Întâi prompt, apoi RAG, apoi fine-tuning; seturi de evaluare din cazuri reale; log la fiecare apel (input, output, cost, latență).

## Ordinea sugerată

1. Dockerfile-uri și CI.
2. Headere de securitate.
3. Rate limit pe login.
4. `xmin` pe aprobări și livrabile.
5. Restul, pe măsură ce apare nevoia.
