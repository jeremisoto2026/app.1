# JJXCAPITAL · sincronización P2P aislada por entorno

El Worker llama únicamente a los endpoints internos de JJXCAPITAL en Vercel. No contiene claves de Binance o Bybit ni consulta directamente a los exchanges.

## Producción: Worker existente

El Worker activo conserva su nombre y programación:

- Nombre: `jjxcapital-binance-p2p-sync`
- Configuración: `wrangler.toml`
- Endpoint: `https://app-1-nu-five.vercel.app/api/integrations/binance-p2p/sync`
- Cron: `*/15 * * * *` (cada 15 minutos). Cada cuenta se sincroniza en segundo plano como mucho cada 30 minutos; la sincronización manual desde Perfil sigue disponible en cualquier momento. Antes se ejecutaba cada minuto y agotaba la cuota diaria de lecturas de Firestore.

Sus secretos actuales siguen siendo los de Vercel **Production**:

| Secreto en Cloudflare | Variable en Vercel Production |
| --- | --- |
| `BINANCE_P2P_SCHEDULER_SECRET` | `BINANCE_P2P_SCHEDULER_SECRET` |
| `BYBIT_P2P_SCHEDULER_SECRET` | `BYBIT_P2P_SCHEDULER_SECRET` |

El repositorio está conectado a Cloudflare: al fusionar en `main` cambios de esta carpeta, el Worker se vuelve a desplegar.

## Preview: Worker retirado

El Worker `jjxcapital-p2p-sync-preview` se eliminó de Cloudflare el 25 de diciembre de 2026: llamaba a una rama que ya no existe y fallaba en todas sus ejecuciones. En Preview las conexiones con los exchanges están desactivadas, así que no hace falta.

`wrangler.preview.toml` se conserva solo como referencia. Si algún día se recupera, hay que cambiar antes su endpoint a la dirección de la rama `preview` y crear sus tres secretos (`BINANCE_P2P_SCHEDULER_SECRET`, `BYBIT_P2P_SCHEDULER_SECRET` y `VERCEL_AUTOMATION_BYPASS_SECRET`), distintos de los de Producción.

## Funcionamiento y seguridad

- Binance y Bybit se procesan independientemente, con secretos, bloqueos y cursores propios.
- Se procesan hasta ocho lotes por proveedor en cada ejecución.
- Cada lote sincroniza hasta tres cuentas, así que cada ejecución puede atender hasta 24 por proveedor. Si las primeras tardan más de 12 segundos, las demás pasan al siguiente lote.
- Solo se pide otro lote cuando quedan cuentas pendientes.
- Si el exchange limita las consultas (429), esa cuenta espera 30 minutos. Si rechaza la clave (401) o la ubicación (451), espera 6 horas. Volver a conectar la cuenta quita la pausa.
- Bybit usa la misma ruta con `?provider=bybit`.
- Un fallo en un proveedor no impide intentar el otro.
- El programador de respaldo de GitHub Actions solo se ejecuta a mano.
- El botón «Sincronizar ahora» continúa disponible.
- Las claves API de los exchanges permanecen cifradas en Firestore y solo se descifran en el backend.
- El backend selecciona explícitamente secretos Production o Preview según `VERCEL_ENV`; Preview nunca utiliza un secreto de Production como alternativa.
- Los endpoints validan los secretos con comparación en tiempo constante; GitHub Actions mantiene la verificación OIDC.
