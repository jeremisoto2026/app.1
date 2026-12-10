# Configuración segura de pagos de JJXCAPITAL

## Estado actual

La interfaz y las funciones de servidor están preparadas en la rama de trabajo. Los cobros reales permanecen sin habilitar hasta configurar credenciales en Vercel y validar los flujos. No subas claves privadas a GitHub ni antepongas REACT_APP_ a ninguna clave secreta.

## 1. Variables de entorno de Vercel

En Project → Settings → Environment Variables, configúralas primero para Preview y prueba la versión de prueba.

### Firebase / Firestore (servidor)

- FIREBASE_PROJECT_ID: jjxcapital-2
- FIREBASE_SERVICE_ACCOUNT_JSON: contenido JSON completo de una cuenta de servicio del proyecto Firebase, guardado como variable secreta del servidor. También se puede configurar mediante FIREBASE_CLIENT_EMAIL y FIREBASE_PRIVATE_KEY.
- FIREBASE_CLIENT_EMAIL: solo si se usa el formato de variables separadas.
- FIREBASE_PRIVATE_KEY: clave privada de la cuenta de servicio, solo si se usan variables separadas.

La cuenta de servicio debe tener permiso de escritura/lectura en Firestore (por ejemplo, el rol de IAM mínimo que permita operar con Cloud Firestore). Guarda estas credenciales únicamente en Vercel. No las incluyas en el código, repositorio, navegador ni mensajes.

### Blockchain: USDT por BEP20

- BLOCKCHAIN_RECEIVER_ADDRESS: 0x4c64b783f1babc0a2fe62f174873f415393c2269
- BSC_USDT_CONTRACT: opcional; el valor predeterminado del código es 0x55d398326f99059fF775485246999027B3197955.
- BSC_RPC_URL: opcional; predeterminado https://bsc-dataseed.bnbchain.org.

La red verificada es BNB Smart Chain Mainnet, BEP20, Chain ID 56. El código comprueba la wallet de origen, el contrato del token, el destinatario, la cantidad exacta y 12 confirmaciones. Las órdenes cuestan exactamente 15 USDT. La web solo ofrece pagar retirando desde un exchange (ver el párrafo siguiente). La API sigue aceptando órdenes vinculadas a una wallet de origen declarada al crearlas (`senderAddress`), pensadas para añadir más métodos de pago en el futuro: solo se acepta una transferencia enviada desde esa wallet, y cada wallet solo puede estar en una orden pendiente a la vez (colección privada `blockchainSenderIndex`). Así una transferencia visible en la blockchain no puede reclamarse desde otra cuenta.

Los retiros desde un exchange salen de wallets del propio exchange, así que la orden (`fixed_15_exchange_v1`) no se vincula a ninguna wallet de origen. Pro se activa en cuanto el TxID muestra exactamente 15 USDT al destinatario dentro del plazo de la orden. Se rechaza la transferencia si sale de una wallet que otra cuenta tenía reservada en ese momento. Riesgo aceptado: si alguien ve en la blockchain el TxID del retiro de otra persona y lo introduce antes, Pro se activa en la cuenta equivocada; en ese caso, revísalo con soporte.

Las órdenes antiguas con importe fraccionario único siguen verificándose; las de 15 USDT creadas sin wallet de origen (`fixed_15_v1`) requieren revisión manual.

Antes de activar los pagos, confirma en tu propia wallet que la dirección de recepción está bajo tu control y que el token que deseas recibir coincide con el contrato configurado. No todas las redes que usan direcciones 0x son la misma red.

## 2. Flujos implementados

- POST /api/payments/blockchain/create-invoice: crea una orden individual BEP20 para la cuenta autenticada de 15 USDT, vinculada a la wallet de origen o, con `mode: "exchange"`, para pagar desde un exchange.
- POST /api/payments/blockchain/verify: verifica el TxID contra BNB Smart Chain, exige el token/destinatario/importe de la orden y evita reutilizar la misma transacción.
- GET /api/payments/history: devuelve únicamente el historial de la cuenta autenticada.

Los endpoints exigen un ID token válido de Firebase. La suscripción se escribe desde servidor con credenciales privilegiadas; el cliente no puede activarse Pro cambiando el estado desde el navegador.

## 3. Puesta en marcha

1. Configura primero las variables de Preview y guarda los cambios.
2. Prueba la pantalla de Perfil y la creación de órdenes sin enviar fondos reales.
3. Para BEP20, prueba con una transacción controlada cuando verifiques el contrato, la dirección y las confirmaciones.
4. Solo después de completar las pruebas, configura las variables de Production.

No compartas la clave privada de Firebase ni ningún token de autorización. Si una llamada responde que faltan credenciales, la orden no se ha pagado ni el plan se ha activado.
