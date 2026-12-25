# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Traders P2P de cripto hispanohablantes que compran y venden USDT (y otras monedas) contra fiat en Binance P2P y Bybit P2P, y que encadenan esas órdenes en arbitrajes. Usan la app a partes iguales en el móvil (registrar y revisar al vuelo, entre órdenes) y en el escritorio (revisar historial, simular, exportar). Confirmado por el usuario.

## Product Purpose

JJXCAPITAL lleva el control de las operaciones P2P y de las sesiones de arbitraje: importa automáticamente las órdenes completadas de Binance y Bybit P2P mediante APIs de solo lectura, permite registrar operaciones manuales, calcula el beneficio realizado por moneda (FIFO, sin mezclar USD, USDT y EUR), simula operaciones P2P y arbitrajes con sus comisiones, y exporta el historial a Excel. El éxito es que el trader sepa en todo momento cuánto gana de verdad y tenga cada operación trazable.

## Positioning

Lo primero que debe transmitir es seguridad y control (confirmado por el usuario): las conexiones son de solo lectura, nunca crean órdenes, pagan, liberan ni retiran fondos, y los números quedan en orden.

## Operating Context

- Navegación de la app: Resumen (Dashboard), Simulador (P2P y Arbitraje), Arbitrajes (sesiones), Operaciones, Historial, Perfil. En móvil, barra de navegación inferior.
- Conexión de APIs de Binance y Bybit P2P desde Perfil; la sincronización corre en segundo plano.
- Plan Pro de 15 USDT al mes, pagado solo desde un exchange por BEP20 (importe exacto de 15 USDT). No existe la opción de pago desde wallet.
- En los despliegues Preview de Vercel los pagos y la conexión P2P están deshabilitados a propósito.

## Capabilities and Constraints

- React (Vite) con Tailwind; backend en funciones serverless de Vercel (`api/`) con Firebase por REST, más un Worker de Cloudflare como programador.
- Idioma de la interfaz: español.
- Existe un selector de tema claro/oscuro en la app.
- La app es una herramienta de organización y simulación; no constituye asesoramiento de inversión.

## Brand Commitments

- Se mantiene el nombre JJXCAPITAL. El isotipo se rediseñó en diciembre de 2026 a petición del usuario (`public/jjxcapital-mark.svg`, `public/jjxcapital-logo.svg`; ver DESIGN.md). Colores, tipografía y estilo pueden cambiar por completo (confirmado por el usuario).

## Evidence on Hand

- No hay testimonios, clientes, cifras de uso ni capturas reales de cuentas. No inventarlos; cualquier dato de demostración en la landing se etiqueta como ilustrativo.
- Contacto de soporte: soportejjxcapital@gmail.com.

## Product Principles

1. Seguridad visible: decir siempre qué puede y qué no puede hacer cada conexión.
2. Cada moneda en su sitio: nunca sumar importes de divisas distintas como si fueran la misma.
3. Trazabilidad: cada beneficio se puede seguir hasta sus operaciones.
4. Simular antes de actuar, con comisiones incluidas.
