# Toorband Casino

**Juega aquí: https://luckicla.github.io/toorbandcasino/**

Casino místico con arcanos del tarot (Blackjack y Texas Hold'em). **Moneda ficticia (Óbolos): no hay dinero real ni pasarelas de pago.**

Node 22+, sin dependencias (`node:http`, `node:sqlite`, `node:crypto`).

## Arrancar

```sh
node server/index.js      # o: npm start
node --test                # tests (o: npm test)
```

La BD se crea sola en `data/casino.db` (la carpeta `data/` está en `.gitignore`; los avatares van a `data/avatars/`).

## Variables de entorno

| Variable | Por defecto | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP |
| `HOST` | `0.0.0.0` | Interfaz de escucha |
| `COOKIE_SECURE` | (vacío) | `1` añade `Secure` a la cookie y HSTS. Úsalo tras HTTPS |
| `ORIGIN` | mismo host | Origen(es) permitidos en el WebSocket, separados por comas (p. ej. `https://casino.ejemplo.com`) |
| `TRUST_PROXY` | (vacío) | `1` usa la última IP de `X-Forwarded-For` para el rate-limit |
| `DATA_DIR` | `./data` | Carpeta de datos (avatares y BD) |
| `DB_PATH` | `DATA_DIR/casino.db` | Ruta del archivo SQLite |

Pruebas/ajuste: `RL_AUTH_MAX` (intentos de login/registro por IP cada 5 min, 10), `RL_API_MAX` (peticiones/min por IP, 600), `DISCONNECT_GRACE_MS` (60000), `ENGINE_DIR`.

## Seguridad (resumen)

- Contraseñas con scrypt (N=16384) y sal de 16 B; sesiones de 30 días con token aleatorio guardado como SHA-256 y rotado cada 24 h.
- Cookie `tbc_session` HttpOnly, SameSite=Lax. Las peticiones que modifican exigen `X-TBC: 1`.
- CSP estricta, `nosniff`, `frame-ancestors 'none'`, límite de body de 600 KB (800 KB en el avatar).
- WebSocket propio con comprobación de `Origin`, máscara obligatoria, frames de hasta 64 KB.

## Notas de API

- `copies` en `/api/collection` son **copias extra** (duplicados). Mejora a II gasta 2 y a III gasta 3.
- `Item` de arcano puede incluir `dust` cuando un duplicado a nivel máximo se convierte en polvo.
- Mensaje WS adicional: `{t:'left',reason,refunded}` cuando sales de la mesa (sin fichas, inactividad, cierre...).

## Desplegar en la nube

Incluye `Dockerfile` (Node 22, sin dependencias). Necesita **un disco persistente montado en `/data`** (ahí van la base de datos y las fotos de perfil) y **una sola instancia** (las salas viven en memoria).

**Railway** (recomendado): New Project → Deploy from GitHub repo → `toorbandcasino`. Usa `railway.json` solo. Después: clic derecho en el servicio → *Attach Volume* con ruta `/data`, y en *Settings → Networking* pulsa *Generate Domain*.

**Render**: New → Blueprint → este repo (usa `render.yaml`, plan Starter + disco de 1 GB). El plan gratis no sirve porque borra el disco.

Variables ya puestas en la imagen: `COOKIE_SECURE=1`, `TRUST_PROXY=1`, `DATA_DIR=/data`. Opcional: `ORIGIN=https://tudominio` si usas dominio propio. Comprobación de salud: `/healthz`.
