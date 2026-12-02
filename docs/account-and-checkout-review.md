# Revisión de cuenta y checkout

## Alcance funcional

- Registro e inicio de sesión con correo y contraseña. El nombre y el teléfono son opcionales.
- Verificación por correo y recuperación de contraseña con enlaces de un solo uso.
- Perfil autenticado con dirección, municipio y departamento para futuras compras.
- Checkout autenticado con dirección guardada o nueva; el cliente puede guardar la nueva dirección.
- Compra de invitado sin crear una cuenta. El correo y la dirección, municipio y departamento son obligatorios.
- Pago en línea por Web Checkout de Wompi; Sandbox/Producción se separan por configuración y la confirmación depende del webhook firmado, no del retorno del navegador. Los pagos contraentrega anteriores permanecen en el historial.
- Los selectores de dirección muestran alfabéticamente los 33 departamentos y 1.122 municipios de Colombia. Con Envia habilitado y dirección completa, el checkout consulta tarifas de Inter Rapidísimo en COP y añade un colchón fijo de $2.000 COP al precio cotizado, sin aplicar margen porcentual a esa cotización. También puede usar una tarifa configurada para el destino y rango de peso exactos, con el margen configurado para esas tarifas. Si no obtiene una tarifa verificable, no inventa un precio nacional: el comprador debe confirmar el envío con Primaveral. El resumen muestra “Costo de envío”.
- Para compras de invitado, el checkout y la API requieren correo electrónico y teléfono móvil para confirmar el pedido y enviar seguimiento y notificaciones.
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

Para cotizaciones Envia, configura `ENVIA_TOKEN`, `ENVIA_QUOTES_ENABLED=true`, la dirección y el teléfono de origen y su código postal. Solo se llama `POST /ship/rate/` para Inter Rapidísimo; se redondea el precio cotizado en COP al peso entero siguiente y se añade un colchón fijo de $2.000 COP, sin margen porcentual ni el 40/50% histórico. El colchón reduce el riesgo de diferencias pequeñas, pero no garantiza cubrir discrepancias mayores. Envía el subtotal real como valor declarado. El peso usa el peso individual por producto si está configurado, o el peso predeterminado por prenda, multiplicado por cantidad, más el peso predeterminado del empaque; las dimensiones de caja siguen fijas en 30 × 20 × 10 cm. Por ello, la tarifa enviada a Envia se basa en esos datos y puede diferir del costo final si el paquete real tiene otro peso o dimensiones. No se generan guías ni se programan recogidas. Se envían la dirección y el código postal de destino; si no se proporciona un código postal, se envía `000`, que Envia documenta como valor técnico requerido pero ignorado para Colombia. El nombre y teléfono del destinatario en esa solicitud son valores genéricos. La dirección se conserva en el pedido para gestionar manualmente el envío. Si Envia no devuelve una tarifa utilizable, solo una tarifa configurada para ese destino y peso permite continuar; no se usa un estimado nacional.

La integración Colombia debe enviar el código DANE municipal de ocho dígitos en `city` y el código de departamento de Envia en `state` (por ejemplo, Bogotá `DC` y Antioquia `AN`), no el código DANE numérico del departamento. La base local tiene 1.122 municipios y todos sus prefijos DANE coinciden con el departamento del catálogo. La [guía oficial de Envia para Colombia](https://docs.envia.com/docs/shipping-to-colombia.md) indica que el `postalCode` es obligatorio para la API, pero su valor no se usa en Colombia; permite `000`. También documenta que una respuesta de error puede llegar con HTTP 200 y `meta: "error"`. Por eso, una cotización ausente o un error de API no debe comunicarse como falta de cobertura de la transportadora.

La nota de una prueba anterior contra la API de producción de Envia con una ruta y paquete sintéticos no representa una tarifa vigente para un destino real. En esta revisión no había credenciales de Envia configuradas, así que no se hizo una nueva cotización.

Como referencia pública consultada el 1 de diciembre de 2026, el [tarifario oficial de Inter Rapidísimo](https://inter-portalweb-public-docs.s3.us-east-1.amazonaws.com/documents/Tarifario.pdf), vigente desde el 30 de junio de 2026, declara cobertura de mensajería expresa en todos los municipios de Colombia. Para el primer kilo publica $17.600 nacional metropolitano, $20.000 nacional municipal y $31.000 difícil acceso; el peso intermedio se aproxima al kilo siguiente y se liquida el mayor entre peso físico y volumétrico (largo × ancho × alto / 6.000). También informa un sobreflete del 2% sobre el valor declarado. Por tanto, el antiguo estimado fijo de $24.000 era 36,4% superior al ejemplo metropolitano y 20% superior al municipal, pero $7.000 inferior al de difícil acceso, antes de considerar cargos adicionales. El tarifario no asigna esos grupos a cada municipio ni determina el costo de una ruta concreta.

La [página pública de Envia para Inter Rapidísimo](https://envia.com/es-CO/transportadoras/interRapidisimo-CO) anuncia “tarifas preferenciales” y distintos servicios, pero no publica una tabla numérica comparable por destino y paquete. Tampoco se encontró una tabla pública de tarifas corporativas negociadas para comparar con Envia. No hay evidencia pública que demuestre que las cotizaciones Envia sean universalmente 40% o 50% menores que las tarifas directas; ese incremento no es defendible como regla general con la información disponible. En este entorno no hay credenciales de Envia configuradas, así que no se hicieron cotizaciones en vivo ni se puede presentar una comparación por municipio/paquete o inferir falta de cobertura a partir de una cotización ausente. El tarifario oficial sí afirma cobertura nacional; una tarifa Envia ausente significa únicamente que el checkout no tiene un precio verificable para esa ruta.

Para una prueba de pago manual, prepara una Preview y una base aislada con Wompi Sandbox, configura el remitente verificado de Brevo y sigue [la guía E2E](prueba-e2e-pedidos.es.md). Las pruebas automatizadas simulan Brevo y no realizan pagos.

## Validación

La suite `npm test` cubre los flujos de cuenta y checkout con base de datos en memoria y correo simulado, además de guías de interfaz. Para esta corrección pasaron 32/32 pruebas focalizadas de envíos y orientación del checkout; Prettier para los archivos de código modificados y `git diff --check` también pasaron. El typecheck no pudo validarse: `node_modules` está incompleto y TypeScript informa dependencias ausentes como `next` y `lucide-react`; por la misma razón no se ejecutó el build. No se hicieron cotizaciones reales de Envia porque no había credenciales configuradas. El build previo usó una URL de PostgreSQL local ficticia; no se conectó a una base real ni se enviaron correos.
