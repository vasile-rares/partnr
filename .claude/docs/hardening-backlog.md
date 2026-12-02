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

- [x] **Dockerfile-uri și CI** (2026-12-02). `backend/Dockerfile` (un singur fișier, `--build-arg PROJECT=...`, pentru Core, Integrations, Notifications, Storage și Gateway) și `frontend/Dockerfile`, ambele multi-stage, cu `USER` non-root, `.dockerignore` și tag-uri fixe; `.github/workflows/ci.yml` cu build și teste backend, lint și build frontend, și construirea celor 6 imagini. Imaginile Gateway și web au fost construite și pornite local (health 200, pagina de login 200); Core, Integrations, Notifications și Storage nu au fost construite local, doar prin același Dockerfile. **Prima rulare pe GitHub a picat** (NETSDK1064: pachete lipsă, din cauza unui `--mount=type=cache` pentru NuGet care nu ajunge în layer; reparat, pachetele rămân în layer-ul de restore). **Rulat din nou pe GitHub după reparație: de confirmat** (nici actionlint nu a rulat, doar parsarea YAML). Rămân: rularea e2e în CI, publicarea imaginilor într-un registry și un `compose` de producție (porturile gRPC se pun prin `Kestrel__Endpoints__*`, migrațiile sunt un pas de deploy).
- [x] **Headere de securitate, partea statică** (2026-12-02). `next.config.ts` pune pe fiecare pagină HSTS (`max-age=31536000`, fără `includeSubDomains`), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` și un CSP doar cu `frame-ancestors 'none'`, `base-uri`, `form-action` și `object-src 'none'`; `X-Powered-By` e oprit. Headerele din Next nu ajung pe răspunsurile proxiate, așa că gateway-ul adaugă `nosniff` pe orice răspuns. Descărcările de fișiere aveau deja `nosniff` și `attachment`. Testat în `e2e/security-headers.spec.ts` și `ProxyTests`.
- [x] **CSP complet** (2026-12-02). `proxy.ts` pune CSP-ul pe toate paginile, cu nonce nou la fiecare cerere: `script-src 'self' 'nonce-…' 'strict-dynamic'` (plus `'unsafe-eval'` doar în `next dev`), `style-src 'self' 'unsafe-inline'` (sonner și next-themes adaugă `<style>` la rulare; stilurile nu pot rula cod), `default-src`, `img-src`, `font-src` pe `'self'`, `object-src 'none'`, `frame-ancestors 'none'`. Prețul: fiecare pagină se randează la fiecare cerere (fără optimizare statică). Verificat: suita e2e completă pe build de producție, un test care pică la orice încălcare pe paginile principale, dovada într-un browser real că un handler inline și un script scris cu `document.write` sunt blocate, și `next dev` fără încălcări. Nu se acoperă: `connect-src` se bazează pe `'self'` pentru WebSocket-ul SignalR (testat doar în Chromium); când se adaugă un domeniu extern (imagini, analytics, un iframe), se adaugă în `contentSecurityPolicy()`.
- [ ] **HSTS la deploy:** când domeniul final e hotărât, decide `includeSubDomains` / `preload`. Headerele API de pe gateway nu au CSP propriu (Scalar din Development are nevoie de scripturi).
- [x] **Rate limit pe login și register** (2026-12-02). `login` 30 și `register` 10 pe minut pe adresă (setări `RateLimits:*`), 429 cu `Retry-After`, mesaj clar în formulare. Adresa vine din `X-Forwarded-For` doar de la proxy-uri de încredere; gateway-ul adaugă adresa aplicației web în loc s-o înlocuiască (cum făcea implicit YARP). **Până la deploy plafoanele sunt globale** (API-ul vede o singură adresă). La deploy: reverse proxy-ul din față pune `X-Forwarded-For` (suprascriind ce trimite vizitatorul), iar API-ul primește `ForwardedHeaders:ForwardLimit=2` și `KnownNetworks` cu rețelele gateway-ului și ale aplicației web. Contul îl apără și blocarea Identity (5 încercări, 15 minute); nu există încă o limită pe email.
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
3. ~~Rate limit pe login.~~ Făcut.
4. `xmin` pe aprobări și livrabile.
5. Restul, pe măsură ce apare nevoia.
