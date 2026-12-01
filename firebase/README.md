# Firebase-regler

`firestore.rules` och `storage.rules` är hela reglerna för projektet `kudoo-36de9`. Ändra här, inte i konsolen.

## Testa
```bash
npm run test:rules
```
Startar Firestore- och Storage-emulatorn (kräver `firebase-tools` och Java) och kör `tests/rules/`.

## Deploy (bara efter Viktors ja)
```bash
firebase deploy --only firestore:rules,storage --project kudoo-36de9
```
Kontrollera direkt efteråt: ett nytt konto och ett gammalt e-postkonto (logga mat, öppna matlistan med bilder).

## Rulla tillbaka
De regler som gällde före stängningen ligger i `rollback/`. Kopiera in dem i konsolen
(Firestore → Rules, Storage → Rules) eller deploya dem:
```bash
cp firebase/rollback/firestore.rules.2026-12-01 /tmp/firestore.rules
cp firebase/rollback/storage.rules.2026-12-01 /tmp/storage.rules
# peka firebase.json på /tmp-filerna tillfälligt, eller klistra in i konsolen
```

## Vem kommer åt vad
| Sökväg | Läsa | Skriva |
|---|---|---|
| `users/{id}` + `days/**` | ägaren | ägaren (nytt konto bara på egen uid) |
| `config/*` | alla (läses före inloggning) | ingen (konsolen) |
| `food/*`, `recipes/*` (+ Storage) | inloggade | ingen klient (ändras i konsolen). `kudoo_admin` används inte längre |
| `feedback/*` (+ Storage) | ingen | alla, bara nya poster med rätt form |
| allt annat | ingen | ingen |

**Ägare** av `users/{id}`: `id == uid`, `ownerUid == uid`, eller Apple-inloggning med verifierad e-post som är `id` (gamla konton). Appen sätter `ownerUid` vid start (`claimAccountOwner` i `services/accounts.ts`). Stäng inte reglerna förrän nästan alla aktiva gamla konton har fått en ägare (`account_owner` i Mixpanel).
