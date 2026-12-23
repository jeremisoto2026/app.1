# JJXCAPITAL

Aplicación web para registrar operaciones de compra y venta de criptomonedas, agruparlas en arbitrajes, calcular el beneficio realizado con el coste de compra conocido y consultar el historial. Las operaciones P2P de Binance y Bybit pueden importarse automáticamente.

## Funciones disponibles

- Registro de compras y ventas con cantidades, moneda de cotización, tasa de cambio y comisiones, siempre dentro de un arbitraje activo.
- Arbitrajes: cada uno agrupa los movimientos de un par cripto/moneda de cotización y muestra su resultado.
- Resumen de beneficio realizado por moneda de cotización, con método FIFO para emparejar ventas con compras registradas.
- Sincronización P2P de **Binance** y **Bybit** de solo lectura: el usuario conecta una API key de lectura desde su perfil y el servidor importa sus órdenes P2P completadas desde el momento de la conexión. Además de «Sincronizar ahora», un programador en segundo plano (Cloudflare Worker y GitHub Actions como respaldo) sincroniza las cuentas conectadas. No crea órdenes, no libera pagos y no pide permisos de retirada. Ver `docs/BINANCE_P2P_SETUP.md` y `docs/bybit-p2p-preview.md`.
- Simulador unificado P2P y de arbitraje. Son estimaciones manuales: no envían órdenes.
- Historial filtrable, paginado y editable, con exportación CSV ordenada cronológicamente.
- Plan gratuito con límites (300 órdenes, 150 arbitrajes y 50 exportaciones) y plan **JJXCAPITAL Pro** sin límites durante 30 días por 15 USDT.
- Navegación adaptable a escritorio y móvil.
- Acceso mediante correo/contraseña o Google.
- Eliminación de la propia cuenta y sus datos. Solo funciona si `FIRESTORE_ACCOUNT_DELETION_LOCKS_ACTIVE=true` está configurada en Vercel, después de desplegar las reglas de Firestore que respetan el bloqueo de eliminación; sin ella el servidor responde 503.

## Pagos de JJXCAPITAL Pro

La interfaz ofrece un único método de pago: **15 USDT por BNB Smart Chain (BEP20)**, con verificación automática en el servidor.

1. El usuario indica la dirección de **su propia wallet** de origen y crea una orden, válida durante 30 minutos.
2. Envía exactamente 15 USDT desde esa wallet a la dirección de recepción.
3. Introduce el TxID. El servidor comprueba remitente, contrato USDT, destinatario, importe, que la transferencia esté dentro de la ventana de la orden y 12 confirmaciones, y activa Pro durante 30 días.

Reglas que conviene conocer:

- Todas las órdenes piden el mismo importe a la misma dirección pública, así que la wallet de origen es lo único que vincula una transferencia con su orden. Cada wallet solo puede estar en una orden pendiente a la vez, entre todos los usuarios, y cada TxID solo activa un pago.
- **No se puede pagar con un retiro desde un exchange** (Binance, Bybit, OKX…): esos retiros salen de wallets del exchange y no coinciden con la wallet declarada.
- Las órdenes de 15 USDT creadas sin wallet de origen (modo `fixed_15_v1`, entre el 24 de noviembre y el 10 de diciembre de 2026) ya no se verifican automáticamente: un pago hecho con ellas debe revisarse y activarse a mano. Las órdenes antiguas con importe fraccionario único siguen verificándose como antes.
- El backend incluye endpoints de **Binance Pay** (creación de orden y webhook firmado), pero la interfaz no los ofrece como método de pago. Los pagos de Binance Pay ya registrados se siguen mostrando en el historial.
- Los pagos están deshabilitados en los despliegues Preview.

La configuración de variables de entorno está en `docs/PAYMENTS_SETUP.md`.

## Funciones no habilitadas

- Las notificaciones push no están habilitadas en esta versión.
- Se retiró el seguimiento de analítica de terceros que venía en la plantilla; no se inicializa PostHog desde la página.

## Reglas de cálculo

- En una compra, el importe en la moneda de cotización es el coste y la comisión indicada se resta de la cantidad de cripto recibida.
- En una venta, la comisión indicada se resta del importe recibido en la moneda de cotización.
- El beneficio se calcula por par de criptomoneda/moneda de cotización mediante FIFO, solo sobre cantidades cuyo coste de adquisición consta en el historial.
- Las ganancias se muestran con el código de moneda correspondiente (por ejemplo, `USD`, `USDT`, `USDC`, `EUR` o `VES`). No se suman monedas diferentes como si fueran equivalentes.
- La aplicación conserva el nombre técnico histórico `fiat` en los documentos, pero ese campo representa la moneda de cotización: puede ser una moneda tradicional (EUR, USD, VES) o una stablecoin (USDT, USDC).
- Las ventas que exceden la cripto comprada registrada no se cuentan como ventas totalmente cerradas para la tasa de éxito.
- Las operaciones antiguas de Firestore no se migran ni reescriben automáticamente. Si a un registro histórico le faltan fechas, cantidades, coste o comisiones, los datos originales deben revisarse por separado.

## Desarrollo y validación

Requisitos: Node.js 22.12 o posterior y npm. La aplicación se compila con Vite y se prueba con Jest.

```bash
npm install --legacy-peer-deps
npm test -- --watchAll=false --runInBand
npm run build
```

La compilación solo genera la carpeta `build`; no publica automáticamente la aplicación.

## Configuración y seguridad

La autenticación y los datos se gestionan con Firebase. Las reglas de Firestore están en `firestore.rules` y `firebase.json`:

- Cada usuario autenticado solo puede leer su propio documento `users/{uid}`. No se permite enumerar perfiles.
- El alta del perfil exige el plan `free` y contadores a cero; el cliente no puede cambiar su plan, la fecha de alta ni los contadores de uso.
- Las operaciones (`users/{uid}/operations`) se crean desde el servidor (`/api/operations/create`), que aplica los límites del plan; el usuario puede leer, editar y borrar las suyas.
- Los arbitrajes (`sessions`) y los pagos (`payments`) son de solo lectura para el cliente: solo el servidor los crea y modifica.
- Mientras se elimina una cuenta, un bloqueo impide cualquier lectura o escritura directa sobre ella.
- Cualquier otra ruta queda denegada. Las colecciones privadas del servidor (índices de pagos, reservas de wallet, credenciales P2P cifradas, bloqueos) solo son accesibles con la cuenta de servicio.

- Conectar Binance o Bybit exige tener el correo verificado (`lib/verified-email.js`). Las conexiones que ya existían siguen sincronizándose.
- `vercel.json` define la CSP y el resto de cabeceras de seguridad. Si la aplicación necesita un dominio externo nuevo, hay que añadirlo ahí.
- La clave web de Firebase es pública. Antes de restringirla por dominio en Google Cloud, crea otra para el servidor y guárdala en `FIREBASE_API_KEY`: el servidor no envía dominio de origen y dejaría de validar sesiones.

Las funciones de servidor en `api/` se despliegan en Vercel y usan una cuenta de servicio de Firebase; sus variables de entorno se describen en `docs/PAYMENTS_SETUP.md` y `docs/BINANCE_P2P_SETUP.md`. Preview y Production usan proyectos de Firebase separados (`docs/PREVIEW_FIREBASE_SETUP.md`).

**Importante:** añadir estos archivos al repositorio no cambia las reglas activas en Firebase. Antes de desplegarlas, compáralas con las reglas actuales de la consola y prueba al menos dos cuentas distintas: cada cuenta debe poder leer, editar y borrar sus operaciones, pero no acceder al perfil ni a las operaciones de la otra. La publicación de reglas es independiente del despliegue de Vercel y puede bloquear funciones de otra aplicación si el mismo proyecto de Firebase se comparte con otros clientes.

Una vez revisadas y probadas con el proyecto correcto, se pueden desplegar explícitamente con `firebase deploy --only firestore:rules --project jjxcapital-2` usando Firebase CLI autenticado. Cambiar este archivo en el repositorio no las despliega. No se deben guardar claves de cuentas de servicio, tokens ni secretos de Firebase en el frontend o en GitHub.

La configuración cliente del SDK de Firebase está diseñada para ser visible; la seguridad real depende de reglas restrictivas, autenticación y restricciones adecuadas de las API.

## Diseño y experiencia de usuario

- Portada responsive con una jerarquía visual más clara, llamadas a la acción concisas y una vista previa ilustrativa que no presenta cifras ficticias como si fueran datos reales.
- Identidad visual consistente para el espacio de trabajo: fondos oscuros sobrios, acentos violeta/azul, superficies con contraste y controles de formulario unificados.
- Resumen financiero orientado a datos reales, estados vacíos explícitos, flujos de trabajo recomendados y accesos rápidos al registro y al historial.
- Formularios de autenticación y edición adaptables a pantallas pequeñas, con foco de teclado visible y soporte para la preferencia de movimiento reducido.
- Desde el historial se pueden editar las cantidades, el par de monedas, la plataforma y las comisiones de una operación. La edición vuelve a calcular importes derivados y conserva la fecha original; cambiar importes puede alterar el beneficio FIFO de ventas posteriores. El historial también permite ordenar por fecha, limpiar filtros, consultar recuentos y navegar por páginas de diez operaciones; la paginación se ajusta al eliminar registros.
- Metadatos de navegador actualizados y tipografía basada en fuentes del sistema para evitar una solicitud de fuente externa innecesaria.

La interfaz no promete beneficios, no ejecuta órdenes de trading y no sustituye la verificación de los registros financieros. Antes de publicar se deben validar visualmente los principales flujos con una sesión real y probar los permisos de Firebase con cuentas separadas.
