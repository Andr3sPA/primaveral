# Revisión de cuenta y checkout

## Alcance funcional

- Registro e inicio de sesión con correo y contraseña. El nombre y el teléfono son opcionales.
- Verificación por correo y recuperación de contraseña con enlaces de un solo uso.
- Perfil autenticado con dirección, municipio y departamento para futuras compras.
- Checkout autenticado con dirección guardada o nueva; el cliente puede guardar la nueva dirección.
- Compra de invitado sin crear una cuenta. El correo y la dirección, municipio y departamento son obligatorios.
- Pago en línea por Web Checkout de Wompi; Sandbox/Producción se separan por configuración y la confirmación depende del webhook firmado, no del retorno del navegador. Los pagos contraentrega anteriores permanecen en el historial.
- Los selectores de dirección cubren los 33 departamentos y 1.122 municipios de Colombia. Con Envia habilitado, un código postal y una dirección, el checkout consulta únicamente tarifas de Inter Rapidísimo y confirma al comprador el cargo de envío de Primaveral: la cotización de Envia más un margen de seguridad configurable (35% por defecto, dentro del rango de 30–40%). El margen se aplica una sola vez. No afirma que ese cargo sea idéntico a la factura que Inter Rapidísimo cobrará al negocio, pues el despacho se contrata directamente fuera de Envia. Si no hay cotización de Envia, se muestra la tarifa configurada o el respaldo nacional claramente identificado como tal, con una advertencia de que el costo al despachar puede diferir.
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

El token de Envia debe configurarse como `ENVIA_TOKEN` en el entorno de servidor, junto con `ENVIA_QUOTES_ENABLED=true`, dirección de origen, código postal y teléfono del negocio. Solo se llama `POST /ship/rate/` para Inter Rapidísimo; no se generan guías ni se programan recogidas. Se envían datos mínimos de cotización, el código postal y la dirección que el comprador proporciona; los nombres y teléfonos del destinatario en la solicitud son valores genéricos. La dirección postal se conserva en el pedido para la gestión manual del envío.

La integración se comprobó contra la API de producción de Envia con una ruta y paquete sintéticos: respondió con dos opciones de servicio de Inter Rapidísimo. La cotización no compró una guía ni programó una recogida.

Como referencia pública consultada el 1 de diciembre de 2026, el [tarifario oficial de Inter Rapidísimo](https://inter-portalweb-public-docs.s3.us-east-1.amazonaws.com/documents/Tarifario.pdf), vigente desde el 30 de junio de 2026, publica un precio base nacional de mensajería expresa de $17.600 para el primer kilo y calcula el peso facturable como el mayor entre el peso físico y el volumétrico (largo × ancho × alto / 6.000). Sobre ese precio base, un margen de 30–40% equivale a $22.880–$24.640 (35%: $23.760), antes de posibles sobrefletes y servicios adicionales; el tarifario también señala un sobreflete del 2% sobre el valor declarado. Es una comparación orientativa con la tabla pública, no una confirmación de la tarifa corporativa de este negocio ni una comparación exacta con una cotización de Envia para el mismo paquete; Envia describe sus tarifas de Inter Rapidísimo como [preferenciales](https://envia.com/es-CO/transportadoras/interRapidisimo-CO) y varían por cuenta y servicio. En la comprobación de checkout en producción del 1 de diciembre se recibió la opción nacional de respaldo de $24.000 (margen configurado del 20%), no una opción de Envia; por eso no se toma ese resultado como cotización real del transportista. No había credenciales Envia disponibles en este entorno para repetir ahora una consulta autenticada.

Para una prueba de pago manual, prepara una Preview y una base aislada con Wompi Sandbox, configura el remitente verificado de Brevo y sigue [la guía E2E](prueba-e2e-pedidos.es.md). Las pruebas automatizadas simulan Brevo y no realizan pagos.

## Validación

La suite `npm test` cubre los flujos de cuenta y checkout con base de datos en memoria y correo simulado, además de guías de interfaz. En esta revisión pasaron 15/15 pruebas, `npm run typecheck`, `npm run build` y Prettier para los archivos modificados. El build usó una URL de PostgreSQL local ficticia; no se conectó a una base real ni se enviaron correos.
