# valleytech-site

Sitio público de ValleyTech: planes, prueba gratis con tarjeta (Wompi), pago inmediato
(Web Checkout de Wompi) y creación del usuario en el CRM tras el pago.

- Sin dependencias ni build: `node server.mjs` (Node 20+).
- Configuración por variables de entorno (Railway → Variables):
  - `CRM_URL` — URL pública del CRM (API y login). Obligatoria.
  - `WHATSAPP` — número de contacto, p. ej. `573225435157`.
  - `META_BADGE` — `tech_provider` (por defecto), `member` (miembro de Meta Business Partners) o `business_partner` (solo cuando Partner Center muestre "Con insignia").
- Páginas: `/` (inicio, planes, checkout), `/registro` (tras el pago), `/terminos`, `/privacidad`.
- Enlaces directos: `/?plan=growth&mode=trial` abre el checkout de ese plan.

Desarrollo local: `CRM_URL=http://localhost:3000 node server.mjs` → http://localhost:8080
