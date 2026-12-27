# Varde

Et brettspill for to, i en stue i nettleseren: **https://varde.byte2d.no**

## Regler

Brettet har 37 groper. Hver spiller har 18 steiner, og lys begynner. På din tur gjør du én av to ting:

1. **Legg** en stein i en tom grop.
2. **Hopp** med et tårn som har din farge øverst. Det går rett fram, nøyaktig så mange steg som det er høyt, og må lande på et motstandertårn som ikke er høyere enn ditt. De to blir til ett tårn, som du styrer.

Den øverste steinen avgjør hvem som styrer et tårn. Tårn flytter samlet og deles aldri.

Du vinner når tårnene dine danner en kjede mellom to motsatte sider, eller når motstanderen ikke har noe lovlig trekk.

## Filer

- `src/rules.js` – reglene, uten grafikk
- `src/scene.js` – stua, brettet og steinene (three.js)
- `src/main.js` – menyer, trekk og partier
- `src/fysikk.js` – fysikken i «Lek med brettet» (Rapier), lastes først når den brukes
- `src/net.js` – online spill (Supabase)
- `supabase/varde.sql` – tabellen og funksjonene i databasen
- `app.js` – ferdig bygget kode som nettsiden bruker

## Endre noe

```
npm install
npm run build
```

Commit også `app.js`, `fysikk.js` og `index.html`. GitHub Pages publiserer `main` slik den ligger.
