# Revisión de cuenta y checkout

## Alcance funcional

- Registro e inicio de sesión con correo y contraseña. El nombre y el teléfono son opcionales.
- Verificación por correo y recuperación de contraseña con enlaces de un solo uso.
- Perfil autenticado con dirección, municipio y departamento para futuras compras.
- Checkout autenticado con dirección guardada o nueva; el cliente puede guardar la nueva dirección.
- Compra de invitado sin crear una cuenta. El correo y la dirección, municipio y departamento son obligatorios.
- Pago en línea por Web Checkout de Wompi; Sandbox/Producción se separan por configuración y la confirmación depende del webhook firmado, no del retorno del navegador. Los pagos contraentrega anteriores permanecen en el historial.
- Los selectores de dirección cubren los 33 departamentos y 1.122 municipios de Colombia. Con Envia habilitado, un código postal y una dirección, el checkout consulta únicamente tarifas de Inter Rapidísimo y calcula el cargo de Primaveral como tarifa Envia × 1,40 más COP $2.000 (ambos ajustes configurables; el porcentaje permite 30–40% y el cargo fijo COP $0–$20.000). Es una política de precio y colchón para el despacho manual, no evidencia de que Envia cobre 40% menos ni garantía de que coincida con la factura de Inter Rapidísimo. Las tarifas locales y el respaldo nacional conservan su propio costo y margen configurados; no reciben este ajuste Envia adicional. El formulario no tiene selector de tarifas ni aviso de respaldo redundante; el resumen muestra el cargo como “Costo de envío”.
- Seguimiento público sin sesión por número de pedido y correo de compra, además de enlaces privados en los correos de confirmación, pago y cambios de estado.

## Arquitectura y protecciones

- NextAuth Credentials autentica; tRPC valida las entradas y Prisma persiste los datos.
- Los tokens de verificación y recuperación se guardan como hash en `VerificationToken`; vencen a las 24 horas y 1 hora, respectivamente.
- Las solicitudes de recuperación usan una respuesta uniforme. Los enlaces se generan desde `APP_URL` y producción requiere HTTPS.
- La entrega de correo usa Brevo mediante HTTP. Se configura con `API_KEY_BREVO` (o `BREVO_API_KEY`), `BREVO_SENDER_EMAIL` y `APP_URL`; `BREVO_SENDER_NAME` es opcional.
- La API vuelve a comprobar usuario verificado, disponibilidad y stock. El pedido, sus líneas, el pago pendiente, la reducción de existencias y el guardado opcional de dirección se ejecutan dentro de una transacción.
- Los enlaces de correo de seguimiento se firman con `AUTH_SECRET`; los enlaces aleatorios existentes continúan validándose mediante su hash guardado. La búsqueda pública por número/correo solo devuelve estado, pago y productos, no dirección ni teléfono.
- Los estados del pedido siguen una secuencia controlada: recibido → preparación → listo para entrega → entregado; se puede cancelar mientras el pedido siga abierto. Los pedidos entregados o cancelados son terminales.
- Al cancelar un pedido se devuelve el stock reservado en la misma transacción.
- `Order.userId` y la relación a la cuenta son opcionales para conservar pedidos de invitado; municipio y departamento son opcionales en el esquema para compatibilidad con pedidos históricos, pero requeridos por el checkout.
- La migración incremental de direcciones y pedidos de invitado no es una migración inicial. No ejecutar `prisma db push` contra producción; revisar la guía de migraciones antes de cambiar una base persistente.

## Interfaz y correos

- La tienda, navegación, catálogo, páginas de cuenta y checkout usan una identidad floral morada, rosa y dorada, con botones y controles de alto contraste, objetivos táctiles grandes, navegación de carrito accesible y una preferencia de movimiento reducido respetada. El catálogo destaca un producto real cuando hay imagen disponible y el seguimiento indica por separado el estado del pedido y del pago.
- Los correos de verificación y recuperación usan un único botón de acción destacado, un mensaje conciso con saludo y vencimiento, y conservan el enlace absoluto en texto plano para lectores sin formato HTML.

## Operación local

El token de Envia debe configurarse como `ENVIA_TOKEN` en el entorno de servidor, junto con `ENVIA_QUOTES_ENABLED=true`, dirección de origen, código postal y teléfono del negocio. `ENVIA_PRICE_UPLIFT_PERCENT` define el incremento porcentual (por defecto 40%, límites 30–40%) y `ENVIA_FIXED_SURCHARGE_COP` define el cargo fijo adicional en pesos (por defecto $2.000, límites $0–$20.000). La fórmula se aplica una sola vez a las cotizaciones Envia: `ceil(tarifa Envia × (1 + porcentaje/100)) + cargo fijo`. Solo se llama `POST /ship/rate/` para Inter Rapidísimo; no se generan guías ni se programan recogidas. Se envían datos mínimos de cotización, el código postal y la dirección que el comprador proporciona; los nombres y teléfonos del destinatario en la solicitud son valores genéricos. La dirección postal se conserva en el pedido para la gestión manual del envío. Los fallbacks configurados no reciben este porcentaje/cargo Envia; usan el margen local que ya tienen.

La integración se comprobó contra la API de producción de Envia con una ruta y paquete sintéticos: respondió con dos opciones de servicio de Inter Rapidísimo. La cotización no compró una guía ni programó una recogida.

Como referencia pública consultada el 1 de diciembre de 2026, el [tarifario oficial de Inter Rapidísimo](https://inter-portalweb-public-docs.s3.us-east-1.amazonaws.com/documents/Tarifario.pdf) (edición 2026–2027) publica un precio base nacional de mensajería expresa de $17.600 para el primer kilo, con peso facturable mayor entre físico y volumétrico (largo × ancho × alto / 6.000), además de posibles recargos. Sobre ese ejemplo, la política de Primaveral de 40% + $2.000 daría $26.640. No hay evidencia oficial publicada de que una cotización Envia sea siempre 40% menor que contratar directamente con Inter Rapidísimo: Envia presenta sus tarifas como [preferenciales](https://envia.com/es-CO/transportadoras/interRapidisimo-CO), mientras el costo depende de servicio, origen/destino, paquete, recargos y convenio de cuenta. El 40% y los $2.000 son por tanto una decisión de colchón comercial solicitada, no una tasa universal confirmada. La cotización de producción anterior comprobó únicamente el endpoint de tarifas con datos sintéticos y no compró guía ni programó recogida; no había token disponible en este entorno para repetirla en esta revisión.

Para una prueba de pago manual, prepara una Preview y una base aislada con Wompi Sandbox, configura el remitente verificado de Brevo y sigue [la guía E2E](prueba-e2e-pedidos.es.md). Las pruebas automatizadas simulan Brevo y no realizan pagos.

## Validación

La suite `npm test` cubre los flujos de cuenta y checkout con base de datos en memoria y correo simulado, además de guías de interfaz. En la actualización anterior pasaron 12/12 pruebas focalizadas de envíos. Para el ajuste de precio actual, `git diff --check` pasó, pero no se pudieron volver a ejecutar tests, formato, typecheck ni build porque `npm ci` no terminó y dejó incompleto `node_modules`. El build previo usó una URL de PostgreSQL local ficticia; no se conectó a una base real ni se enviaron correos.
