/**
 * Enriches the parsed dump with business-friendly Spanish copy and builds
 * the standalone data file consumed by the UI (window.DB).
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const schema = JSON.parse(fs.readFileSync(path.join(root, 'schema.json'), 'utf8'));

const DOMAINS = [
  { id: 'personas', label: 'Personas y cuentas', short: 'Personas', icon: '👥', color: '#0284C7', soft: '#E0F2FE', gradient: ['#0369A1', '#38BDF8'] },
  { id: 'catalogo', label: 'Catálogo y productos', short: 'Catálogo', icon: '🛍️', color: '#15803D', soft: '#ECFDF5', gradient: ['#15803D', '#4ADE80'] },
  { id: 'compras', label: 'Compras y pedidos', short: 'Compras', icon: '🛒', color: '#00A8E8', soft: '#E0F7FF', gradient: ['#0369A1', '#00A8E8'] },
  { id: 'pagos', label: 'Pagos y cobros', short: 'Pagos', icon: '💳', color: '#0E7490', soft: '#E6FFFB', gradient: ['#0E7490', '#2DD4BF'] },
  { id: 'logistica', label: 'Envíos y logística', short: 'Envíos', icon: '🚚', color: '#0F766E', soft: '#ECFDF5', gradient: ['#0F766E', '#5EEAD4'] },
  { id: 'sistema', label: 'Sistema y auditoría', short: 'Sistema', icon: '🛡️', color: '#475569', soft: '#F1F5F9', gradient: ['#475569', '#94A3B8'] },
];

const TABLE_META = {
  tb_users: {
    friendly: 'Cuentas con acceso al sistema',
    description: 'El punto de partida de toda la plataforma. Guarda el correo, el alias y la contraseña de cada cuenta; desde aquí se conectan los compradores, los vendedores y los perfiles personales.',
    domain: 'personas', icon: '👤', defaultExpanded: true,
  },
  tb_people: {
    friendly: 'Datos personales de cada cuenta',
    description: 'Complementa la cuenta de acceso con la información humana: nombre, apellidos, fecha de nacimiento, género, país y teléfono. La relación con la cuenta es uno a uno.',
    domain: 'personas', icon: '🪪', defaultExpanded: false,
  },
  tb_user_addresses: {
    friendly: 'Libreta de direcciones para entregas',
    description: 'Cada usuario puede guardar varias direcciones con una etiqueta, los datos de quien recibe, coordenadas e indicaciones para el repartidor. Una de ellas puede marcarse como principal.',
    domain: 'personas', icon: '📍', defaultExpanded: false,
  },
  tbd_address_components: {
    friendly: 'Desglose estructurado de las direcciones',
    description: 'Divide una dirección en piezas reutilizables (calle, número, colonia, ciudad…). Se conecta consigo misma para representar componentes que dependen de otros dentro de la misma dirección.',
    domain: 'personas', icon: '🧭', defaultExpanded: false,
    tags: ['Jerarquía'],
  },
  tbc_categories: {
    friendly: 'Árbol de categorías del catálogo',
    description: 'Organiza los productos en categorías que pueden depender de otra categoría padre. El resultado es un árbol flexible, por ejemplo Ropa → Hombre → Camisas.',
    domain: 'catalogo', icon: '🗂️', defaultExpanded: true,
    tags: ['Jerarquía'],
  },
  tb_products: {
    friendly: 'Catálogo central de productos',
    description: 'Reúne todo lo que se puede vender: nombre comercial, SKU único, descripción, precio actual y existencias. Es la entidad que alimenta carritos, pedidos, reseñas y listas de deseos.',
    domain: 'catalogo', icon: '📦', defaultExpanded: true,
  },
  tbc_product_brands: {
    friendly: 'Marcas disponibles en la tienda',
    description: 'Catálogo de marcas y su país de origen. En este respaldo todavía no está enlazado con la tabla de productos mediante una llave foránea.',
    domain: 'catalogo', icon: '🏷️', defaultExpanded: false,
    notice: 'Tabla de catálogo sin relación FK con tb_products.',
  },
  tbd_product_images: {
    friendly: 'Galería de imágenes de los productos',
    description: 'Guarda las fotografías de cada producto, cuál es la principal y en qué orden deben mostrarse en la ficha comercial.',
    domain: 'catalogo', icon: '🖼️', defaultExpanded: false,
  },
  tbd_product_reviews: {
    friendly: 'Opiniones y calificaciones de clientes',
    description: 'Cada usuario puede valorar un producto con una calificación de 1 a 5 estrellas y dejar un comentario. Sirve para construir confianza en la tienda.',
    domain: 'catalogo', icon: '⭐', defaultExpanded: false,
  },
  tbd_products_categories: {
    friendly: 'Clasificación de productos por categoría',
    description: 'Tabla puente que resuelve la relación de muchos a muchos entre productos y categorías. Un producto puede estar en varias categorías y una categoría agrupa muchos productos.',
    domain: 'catalogo', icon: '🔗', defaultExpanded: false,
    tags: ['N:M', 'Entidad asociativa'],
    notice: 'La columna product_ID no tiene una FK declarada hacia tb_products en el dump.',
  },
  tbd_products_users_providers: {
    friendly: 'Quién ofrece cada producto y cómo',
    description: 'Conecta usuarios con productos que ofrecen a la venta. El tipo de relación indica si son propietarios, revendedores o distribuidores, y desde qué fecha está disponible.',
    domain: 'catalogo', icon: '🤝', defaultExpanded: true,
    tags: ['N:M', 'Entidad asociativa'],
  },
  tbd_users_wishlist_products: {
    friendly: 'Lista de deseos de los usuarios',
    description: 'Productos favoritos que un usuario guarda para revisar más tarde. Es una relación de muchos a muchos entre cuentas y productos.',
    domain: 'catalogo', icon: '💚', defaultExpanded: false,
    tags: ['N:M', 'Entidad asociativa'],
  },
  tb_carts: {
    friendly: 'Carritos de compra activos',
    description: 'El carrito de cada usuario mientras compra. La columna user_ID es única, por lo que el diseño permite un solo carrito por cuenta.',
    domain: 'compras', icon: '🛒', defaultExpanded: false,
  },
  tbd_carts_items: {
    friendly: 'Productos dentro de cada carrito',
    description: 'Cada renglón indica qué producto y qué proveedor se agregaron al carrito, además de la cantidad deseada. Su llave primaria es compuesta.',
    domain: 'compras', icon: '🧺', defaultExpanded: false,
    tags: ['Entidad asociativa'],
  },
  tb_buyer_orders: {
    friendly: 'Pedidos realizados por los compradores',
    description: 'Representa una compra formal: quién la vende, el subtotal, el costo de envío, el estado de preparación y las fechas de seguimiento. Es el corazón del proceso comercial.',
    domain: 'compras', icon: '🧾', defaultExpanded: false,
  },
  tbd_order_items: {
    friendly: 'Detalle de productos en cada pedido',
    description: 'Congela los datos del producto al momento de la compra: nombre, proveedor, cantidad, precio unitario y subtotal. Un pedido se compone de varios renglones.',
    domain: 'compras', icon: '📋', defaultExpanded: false,
  },
  tbc_order_statuses: {
    friendly: 'Catálogo de estados de un pedido',
    description: 'Define los estados por los que puede pasar un pedido (pendiente, pagado, enviado…). Es una tabla de referencia independiente en este respaldo.',
    domain: 'compras', icon: '🚦', defaultExpanded: false,
  },
  tb_order_payments: {
    friendly: 'Pagos asociados a los pedidos',
    description: 'Registra el cobro de un pedido con el método de pago elegido, el monto total y su estado. Un pedido puede tener varios pagos o intentos.',
    domain: 'pagos', icon: '💳', defaultExpanded: false,
  },
  tbc_payment_methods_types: {
    friendly: 'Tipos de método de pago',
    description: 'Catálogo de formas de pago disponibles (tarjeta, transferencia, billetera…). Los métodos guardados por los usuarios se apoyan en este catálogo.',
    domain: 'pagos', icon: '🏦', defaultExpanded: false,
  },
  tbd_user_payment_methods: {
    friendly: 'Métodos de pago guardados por usuario',
    description: 'Formas de pago que cada usuario puede reutilizar. Guarda el proveedor, una referencia segura, los últimos cuatro dígitos y cuál es el método predeterminado.',
    domain: 'pagos', icon: '🔐', defaultExpanded: false,
  },
  tbd_payment_transactions: {
    friendly: 'Transacciones con la pasarela de pago',
    description: 'Bitácora técnica de cada intento de cobro: referencia del proveedor, monto, moneda, resultado y mensaje de respuesta. Permite auditar y reconciliar pagos.',
    domain: 'pagos', icon: '📡', defaultExpanded: false,
  },
  tbc_shipping_carriers: {
    friendly: 'Paqueterías y transportistas',
    description: 'Catálogo de empresas que mueven los paquetes, con la URL base para rastrear guías y el costo base del servicio.',
    domain: 'logistica', icon: '🚛', defaultExpanded: false,
  },
  tb_order_shipments: {
    friendly: 'Envíos generados para cada pedido',
    description: 'Conecta un pedido con su transportista y su dirección de entrega. Incluye número de guía, estado logístico y fechas estimadas y reales.',
    domain: 'logistica', icon: '📦', defaultExpanded: false,
  },
  tbd_shipment_tracking: {
    friendly: 'Historial de seguimiento del envío',
    description: 'Cada evento de rastreo de un envío: ubicación, descripción y fecha. Permite mostrar una línea de tiempo al cliente y al equipo de soporte.',
    domain: 'logistica', icon: '🗺️', defaultExpanded: false,
  },
  tb_logs: {
    friendly: 'Bitácora de auditoría del sistema',
    description: 'Registra las operaciones Create, Read, Update y Delete sobre las tablas, con el usuario, la fecha y una descripción legible. Alimenta las vistas de trazabilidad del respaldo.',
    domain: 'sistema', icon: '📝', defaultExpanded: true,
    tags: ['Auditoría'],
  },
};

/* Descripciones funcionales por columna: "tabla.columna": "texto" */
const COLUMN_META = {
  'tb_users.ID': 'Identificador único de la cuenta.',
  'tb_users.email': 'Correo con el que la persona inicia sesión; no puede repetirse.',
  'tb_users.nick': 'Alias público y único dentro de la plataforma.',
  'tb_users.password': 'Contraseña cifrada de la cuenta.',
  'tb_users.creation_date': 'Fecha y hora en que se creó la cuenta.',
  'tb_users.last_update': 'Última vez que se modificó la cuenta.',
  'tb_users.last_login': 'Último inicio de sesión registrado.',
  'tb_users.status': 'Indica si la cuenta está activa (1) o bloqueada (0).',

  'tb_people.person_ID': 'Identificador único del perfil personal.',
  'tb_people.user_ID': 'Cuenta de acceso asociada; la relación es uno a uno.',
  'tb_people.courtesy_title': 'Tratamiento con el que se dirige a la persona (Sr., Sra., Mx.).',
  'tb_people.given_names': 'Nombre o nombres de pila.',
  'tb_people.family_names': 'Apellidos de la persona.',
  'tb_people.birth_date': 'Fecha de nacimiento.',
  'tb_people.gender': 'Género declarado por la persona.',
  'tb_people.country_code': 'País de residencia en formato ISO de dos letras (por ejemplo MX).',
  'tb_people.phone': 'Teléfono de contacto.',
  'tb_people.status': 'Vigencia del perfil: activo (1) o inactivo (0).',
  'tb_people.creation_date': 'Fecha en que se creó el perfil.',
  'tb_people.last_update': 'Última actualización del perfil.',

  'tb_user_addresses.ID': 'Identificador único de la dirección.',
  'tb_user_addresses.user_ID': 'Usuario dueño de esta dirección.',
  'tb_user_addresses.address_label': 'Nombre corto para reconocerla, por ejemplo Casa u Oficina.',
  'tb_user_addresses.recipient_name': 'Persona que recibe los pedidos en esta dirección.',
  'tb_user_addresses.recipient_phone': 'Teléfono de contacto del receptor.',
  'tb_user_addresses.delivery_instructions': 'Indicaciones útiles para el repartidor.',
  'tb_user_addresses.latitude': 'Latitud geográfica; debe capturarse junto con la longitud.',
  'tb_user_addresses.longitude': 'Longitud geográfica; debe capturarse junto con la latitud.',
  'tb_user_addresses.is_default': 'Marca la dirección principal del usuario (1 = sí).',
  'tb_user_addresses.status': 'Indica si la dirección sigue disponible (1) o fue dada de baja (0).',
  'tb_user_addresses.creation_date': 'Fecha en que se guardó la dirección.',
  'tb_user_addresses.last_update': 'Última modificación de la dirección.',

  'tbd_address_components.ID': 'Identificador único del componente de dirección.',
  'tbd_address_components.address_ID': 'Dirección a la que pertenece este componente.',
  'tbd_address_components.value': 'Contenido del componente, por ejemplo “Av. Juárez” o “120”.',
  'tbd_address_components.component_type': 'Tipo de pieza: calle, número, colonia, ciudad, código postal, etc.',
  'tbd_address_components.status': 'Vigencia del componente (1 activo, 0 inactivo).',
  'tbd_address_components.address_sup_ID': 'Componente padre dentro de la misma dirección; permite jerarquías.',
  'tbd_address_components.creation_date': 'Fecha en que se registró el componente.',
  'tbd_address_components.last_update': 'Última actualización del componente.',

  'tbc_categories.ID': 'Identificador único de la categoría.',
  'tbc_categories.name': 'Nombre visible de la categoría.',
  'tbc_categories.description': 'Explicación breve de qué agrupa la categoría.',
  'tbc_categories.sup_id_category': 'Categoría padre; queda vacío cuando la categoría es raíz.',
  'tbc_categories.status': 'Vigencia de la categoría (1 activa, 0 inactiva).',

  'tb_products.ID': 'Identificador único del producto.',
  'tb_products.SKU': 'Código de inventario único del producto (Stock Keeping Unit).',
  'tb_products.name': 'Nombre comercial con el que se muestra el producto.',
  'tb_products.description': 'Características y descripción comercial.',
  'tb_products.current_price': 'Precio de venta vigente.',
  'tb_products.current_stock': 'Unidades disponibles en inventario.',
  'tb_products.status': 'Producto activo (1) o dado de baja lógica (0).',
  'tb_products.creation_date': 'Fecha en que se publicó el producto.',
  'tb_products.last_update': 'Última modificación del producto.',

  'tbc_product_brands.ID': 'Identificador único de la marca.',
  'tbc_product_brands.name': 'Nombre de la marca; no se repite.',
  'tbc_product_brands.country_origin': 'País de origen de la marca.',
  'tbc_product_brands.status': 'Vigencia de la marca (1 activa, 0 inactiva).',
  'tbc_product_brands.registration_date': 'Fecha en que se registró la marca.',
  'tbc_product_brands.update_date': 'Última actualización de la marca.',

  'tbd_product_images.ID': 'Identificador único de la imagen.',
  'tbd_product_images.product_ID': 'Producto al que pertenece la imagen.',
  'tbd_product_images.image_url': 'Ruta o URL pública del archivo de imagen.',
  'tbd_product_images.is_primary': 'Indica si es la imagen principal del producto (1 = sí).',
  'tbd_product_images.display_order': 'Orden en que se muestra dentro de la galería.',
  'tbd_product_images.status': 'Vigencia de la imagen (1 activa, 0 oculta).',
  'tbd_product_images.creation_date': 'Fecha en que se agregó la imagen.',
  'tbd_product_images.last_update': 'Última actualización de la imagen.',

  'tbd_product_reviews.ID': 'Identificador único de la reseña.',
  'tbd_product_reviews.product_ID': 'Producto que se está evaluando.',
  'tbd_product_reviews.user_ID': 'Usuario que escribió la reseña.',
  'tbd_product_reviews.rating': 'Calificación de 1 a 5 estrellas.',
  'tbd_product_reviews.comment': 'Comentario u opinión del usuario.',
  'tbd_product_reviews.status': 'Vigencia de la reseña (1 publicada, 0 oculta).',
  'tbd_product_reviews.creation_date': 'Fecha en que se publicó la reseña.',
  'tbd_product_reviews.last_update': 'Última actualización de la reseña.',

  'tbd_products_categories.product_ID': 'Producto clasificado. En el dump no tiene FK declarada.',
  'tbd_products_categories.category_ID': 'Categoría a la que se asigna el producto.',
  'tbd_products_categories.status': 'Indica si la clasificación está vigente (1 = sí).',
  'tbd_products_categories.creation_date': 'Fecha en que se creó la clasificación.',
  'tbd_products_categories.last_update': 'Última actualización de la clasificación.',

  'tbd_products_users_providers.user_ID': 'Usuario que ofrece el producto.',
  'tbd_products_users_providers.product_ID': 'Producto que se ofrece a la venta.',
  'tbd_products_users_providers.type_ownership': 'Papel del usuario: propietario, revendedor o distribuidor.',
  'tbd_products_users_providers.status': 'Vigencia de la oferta (1 activa, 0 inactiva).',
  'tbd_products_users_providers.avalaible_date': 'Fecha desde la que el producto está disponible con ese proveedor (nombre original con errata).',
  'tbd_products_users_providers.creation_date': 'Fecha en que se creó la relación proveedor-producto.',
  'tbd_products_users_providers.last_update': 'Última actualización de la relación.',

  'tbd_users_wishlist_products.user_ID': 'Usuario dueño de la lista de deseos.',
  'tbd_users_wishlist_products.product_ID': 'Producto guardado como favorito.',
  'tbd_users_wishlist_products.status': 'Vigencia del favorito (1 activo, 0 eliminado).',
  'tbd_users_wishlist_products.creation_date': 'Fecha en que se guardó el favorito.',
  'tbd_users_wishlist_products.last_update': 'Última actualización del favorito.',

  'tb_carts.ID': 'Identificador único del carrito.',
  'tb_carts.user_ID': 'Usuario dueño del carrito; es único, por lo que solo puede tener uno.',
  'tb_carts.status': 'Vigencia del carrito (1 activo, 0 cerrado).',
  'tb_carts.creation_date': 'Fecha en que se abrió el carrito.',
  'tb_carts.last_update': 'Última actualización del carrito.',

  'tbd_carts_items.cart_ID': 'Carrito al que pertenece el renglón.',
  'tbd_carts_items.provider_ID': 'Usuario proveedor que ofrece el producto.',
  'tbd_carts_items.product_ID': 'Producto agregado al carrito.',
  'tbd_carts_items.quantity': 'Cantidad de unidades; debe ser mayor que cero.',
  'tbd_carts_items.creation_date': 'Fecha en que se agregó el producto.',

  'tb_buyer_orders.ID': 'Identificador único del pedido.',
  'tb_buyer_orders.seller_ID': 'Usuario vendedor que gestiona el pedido.',
  'tb_buyer_orders.subtotal': 'Suma de los productos antes de sumar el envío.',
  'tb_buyer_orders.shipping_cost': 'Costo de envío cobrado en el pedido.',
  'tb_buyer_orders.fulfillment_status': 'Etapa de preparación y entrega del pedido.',
  'tb_buyer_orders.status': 'Vigencia del pedido (1 activo, 0 cancelado o inactivo).',
  'tb_buyer_orders.creation_date': 'Fecha y hora en que se creó el pedido.',
  'tb_buyer_orders.last_update': 'Última modificación del pedido.',

  'tbd_order_items.ID': 'Identificador único del renglón del pedido.',
  'tbd_order_items.seller_order_ID': 'Pedido al que pertenece este renglón.',
  'tbd_order_items.product_ID': 'Producto comprado.',
  'tbd_order_items.provider_ID': 'Proveedor que surtió el producto.',
  'tbd_order_items.product_name': 'Nombre del producto congelado al momento de la compra.',
  'tbd_order_items.quantity': 'Cantidad comprada; debe ser mayor que cero.',
  'tbd_order_items.unit_price': 'Precio por unidad al momento de la compra.',
  'tbd_order_items.subtotal': 'Resultado de cantidad por precio unitario.',
  'tbd_order_items.creation_date': 'Fecha en que se agregó el renglón.',

  'tbc_order_statuses.ID': 'Identificador único del estado.',
  'tbc_order_statuses.name': 'Nombre del estado; no se repite.',
  'tbc_order_statuses.description': 'Explicación de cuándo aplica el estado.',
  'tbc_order_statuses.status': 'Vigencia del estado en el catálogo (1 activo).',
  'tbc_order_statuses.registration_date': 'Fecha en que se registró el estado.',
  'tbc_order_statuses.update_date': 'Última actualización del estado.',

  'tb_order_payments.ID': 'Identificador único del pago.',
  'tb_order_payments.buyer_order_ID': 'Pedido al que corresponde el pago.',
  'tb_order_payments.user_payment_method_ID': 'Método de pago guardado que se utilizó.',
  'tb_order_payments.total_amount': 'Monto total cobrado por el pedido.',
  'tb_order_payments.payment_status': 'Estado del pago: pendiente, completado, fallido o reembolsado.',
  'tb_order_payments.payment_date': 'Momento en que se procesó el pago.',
  'tb_order_payments.status': 'Vigencia del registro de pago (1 activo).',
  'tb_order_payments.creation_date': 'Fecha en que se creó el registro de pago.',
  'tb_order_payments.last_update': 'Última actualización del pago.',

  'tbc_payment_methods_types.ID': 'Identificador único del tipo de pago.',
  'tbc_payment_methods_types.code': 'Clave corta y única del tipo de pago.',
  'tbc_payment_methods_types.description': 'Descripción del tipo de pago.',
  'tbc_payment_methods_types.status': 'Vigencia del tipo en el catálogo (1 activo).',
  'tbc_payment_methods_types.creation_date': 'Fecha en que se registró el tipo.',
  'tbc_payment_methods_types.last_update': 'Última actualización del tipo.',

  'tbd_user_payment_methods.ID': 'Identificador único del método de pago guardado.',
  'tbd_user_payment_methods.user_ID': 'Usuario dueño del método de pago.',
  'tbd_user_payment_methods.payment_method_type_ID': 'Tipo de pago al que pertenece.',
  'tbd_user_payment_methods.provider': 'Pasarela o emisor que gestiona el método.',
  'tbd_user_payment_methods.provider_method_ref': 'Referencia o token del método en el proveedor.',
  'tbd_user_payment_methods.label': 'Nombre con el que el usuario reconoce el método.',
  'tbd_user_payment_methods.last_four': 'Últimos cuatro dígitos de la tarjeta o cuenta.',
  'tbd_user_payment_methods.is_default': 'Marca el método predeterminado del usuario (1 = sí).',
  'tbd_user_payment_methods.status': 'Vigencia del método (1 activo, 0 eliminado).',
  'tbd_user_payment_methods.creation_date': 'Fecha en que se guardó el método.',
  'tbd_user_payment_methods.last_update': 'Última actualización del método.',

  'tbd_payment_transactions.ID': 'Identificador único de la transacción.',
  'tbd_payment_transactions.order_payment_ID': 'Pago al que pertenece este intento de cobro.',
  'tbd_payment_transactions.gateway_reference': 'Folio o referencia única devuelta por la pasarela.',
  'tbd_payment_transactions.amount': 'Monto enviado a la pasarela.',
  'tbd_payment_transactions.currency': 'Moneda del cobro en formato ISO de tres letras (MXN por defecto).',
  'tbd_payment_transactions.transaction_status': 'Resultado: aprobado, rechazado, error o revertido.',
  'tbd_payment_transactions.response_message': 'Mensaje técnico o explicación devuelta por la pasarela.',
  'tbd_payment_transactions.status': 'Vigencia del registro (1 activo).',
  'tbd_payment_transactions.creation_date': 'Fecha en que se intentó la transacción.',
  'tbd_payment_transactions.last_update': 'Última actualización de la transacción.',

  'tbc_shipping_carriers.ID': 'Identificador único de la paquetería.',
  'tbc_shipping_carriers.name': 'Nombre de la empresa transportista; no se repite.',
  'tbc_shipping_carriers.tracking_url_base': 'URL base para consultar una guía de rastreo.',
  'tbc_shipping_carriers.base_cost': 'Costo base del servicio de envío.',
  'tbc_shipping_carriers.status': 'Vigencia de la paquetería (1 activa, 0 inactiva).',
  'tbc_shipping_carriers.registration_date': 'Fecha en que se registró la paquetería.',
  'tbc_shipping_carriers.update_date': 'Última actualización de la paquetería.',

  'tb_order_shipments.ID': 'Identificador único del envío.',
  'tb_order_shipments.buyer_order_ID': 'Pedido que se está enviando.',
  'tb_order_shipments.shipping_carrier_ID': 'Paquetería que traslada el paquete.',
  'tb_order_shipments.user_address_ID': 'Dirección de entrega elegida por el usuario.',
  'tb_order_shipments.tracking_number': 'Número de guía único del envío.',
  'tb_order_shipments.shipping_status': 'Etapa logística actual del paquete.',
  'tb_order_shipments.shipped_date': 'Fecha y hora en que salió el paquete.',
  'tb_order_shipments.estimated_delivery_date': 'Fecha estimada de entrega.',
  'tb_order_shipments.delivered_date': 'Fecha real en que se entregó.',
  'tb_order_shipments.status': 'Vigencia del envío (1 activo).',
  'tb_order_shipments.creation_date': 'Fecha en que se registró el envío.',
  'tb_order_shipments.last_update': 'Última actualización del envío.',

  'tbd_shipment_tracking.ID': 'Identificador único del evento de rastreo.',
  'tbd_shipment_tracking.order_shipment_ID': 'Envío al que pertenece el evento.',
  'tbd_shipment_tracking.location': 'Lugar donde ocurrió el movimiento.',
  'tbd_shipment_tracking.event_description': 'Descripción del evento logístico.',
  'tbd_shipment_tracking.event_date': 'Fecha y hora del evento.',
  'tbd_shipment_tracking.status': 'Vigencia del evento (1 activo).',
  'tbd_shipment_tracking.creation_date': 'Fecha en que se registró el evento.',
  'tbd_shipment_tracking.last_update': 'Última actualización del evento.',

  'tb_logs.ID': 'Identificador único del evento de auditoría.',
  'tb_logs.table_name': 'Tabla sobre la que se realizó la operación.',
  'tb_logs.table_operation': 'Tipo de operación: Create, Read, Update o Delete.',
  'tb_logs.db_user': 'Usuario o sistema que ejecutó la acción.',
  'tb_logs.operation_date': 'Fecha y hora del evento.',
  'tb_logs.table_description': 'Descripción legible de lo que ocurrió.',
  'tb_logs.operation_status': 'Resultado de la operación (1 correcta, 0 fallida).',
};

/* Explicaciones naturales de cada llave foránea. */
const RELATION_LABELS = {
  'tb_buyer_orders.seller_ID->tb_users.ID': 'Cada pedido pertenece al usuario vendedor indicado en seller_ID. Un usuario puede gestionar muchos pedidos.',
  'tb_carts.user_ID->tb_users.ID': 'Cada carrito pertenece a un único usuario. La restricción UNIQUE garantiza un solo carrito por cuenta.',
  'tb_order_payments.user_payment_method_ID->tbd_user_payment_methods.ID': 'Cada pago utiliza un método guardado por el usuario. Un mismo método puede aparecer en varios pagos.',
  'tb_order_payments.buyer_order_ID->tb_buyer_orders.ID': 'Cada pago corresponde a un pedido. Un pedido puede generar varios pagos o intentos.',
  'tb_order_shipments.user_address_ID->tb_user_addresses.ID': 'Cada envío se entrega en una dirección del usuario. Una dirección puede recibir varios envíos.',
  'tb_order_shipments.shipping_carrier_ID->tbc_shipping_carriers.ID': 'Cada envío lo transporta una paquetería. Una paquetería puede gestionar muchos envíos.',
  'tb_order_shipments.buyer_order_ID->tb_buyer_orders.ID': 'Cada envío pertenece a un pedido. Un pedido puede dividirse en varios envíos.',
  'tb_people.user_ID->tb_users.ID': 'Cada perfil personal corresponde a una sola cuenta y viceversa. La relación es uno a uno porque user_ID es UNIQUE.',
  'tb_user_addresses.user_ID->tb_users.ID': 'Cada dirección pertenece a un usuario. Un usuario puede guardar varias direcciones.',
  'tbc_categories.sup_id_category->tbc_categories.ID': 'Cada categoría puede depender de otra categoría padre. Si se elimina la padre, la hija queda sin categoría superior.',
  'tbd_address_components.address_ID->tb_user_addresses.ID': 'Cada componente describe una parte de una dirección. Una dirección se compone de muchos componentes.',
  'tbd_address_components.address_ID,address_sup_ID->tbd_address_components.address_ID,ID': 'Un componente puede colgar de otro componente de la misma dirección, lo que crea jerarquías internas (por ejemplo, calle → número).',
  'tbd_carts_items.cart_ID->tb_carts.ID': 'Cada renglón pertenece a un carrito. Un carrito contiene muchos renglones.',
  'tbd_carts_items.provider_ID->tbd_products_users_providers.user_ID': 'Cada renglón indica qué proveedor ofrece el producto. Un proveedor puede aparecer en muchos carritos.',
  'tbd_carts_items.product_ID->tbd_products_users_providers.product_ID': 'Cada renglón apunta a un producto ofrecido por un proveedor. Un producto puede estar en muchos carritos.',
  'tbd_order_items.seller_order_ID->tb_buyer_orders.ID': 'Cada renglón detalla un pedido. Un pedido contiene varios productos.',
  'tbd_order_items.product_ID->tbd_products_users_providers.product_ID': 'Cada renglón referencia un producto del catálogo de proveedores.',
  'tbd_order_items.provider_ID->tbd_products_users_providers.user_ID': 'Cada renglón registra el proveedor que surtió el producto.',
  'tbd_payment_transactions.order_payment_ID->tb_order_payments.ID': 'Cada transacción pertenece a un pago. Un pago puede tener varios intentos en la pasarela.',
  'tbd_product_images.product_ID->tb_products.ID': 'Cada imagen pertenece a un producto. Un producto puede tener varias imágenes.',
  'tbd_product_reviews.product_ID->tb_products.ID': 'Cada reseña evalúa un producto. Un producto acumula muchas reseñas.',
  'tbd_product_reviews.user_ID->tb_users.ID': 'Cada reseña la escribe un usuario. Un usuario puede reseñar varios productos.',
  'tbd_products_categories.category_ID->tbc_categories.ID': 'Cada clasificación apunta a una categoría. Una categoría agrupa muchos productos.',
  'tbd_products_users_providers.product_ID->tb_products.ID': 'Cada relación proveedor-producto apunta a un producto del catálogo.',
  'tbd_products_users_providers.user_ID->tb_users.ID': 'Cada relación proveedor-producto pertenece a un usuario que lo ofrece.',
  'tbd_shipment_tracking.order_shipment_ID->tb_order_shipments.ID': 'Cada evento de rastreo pertenece a un envío. Un envío acumula varios eventos.',
  'tbd_user_payment_methods.user_ID->tb_users.ID': 'Cada método de pago guardado pertenece a un usuario.',
  'tbd_user_payment_methods.payment_method_type_ID->tbc_payment_methods_types.ID': 'Cada método guardado usa un tipo del catálogo de pagos.',
  'tbd_users_wishlist_products.product_ID->tb_products.ID': 'Cada favorito apunta a un producto del catálogo.',
  'tbd_users_wishlist_products.user_ID->tb_users.ID': 'Cada favorito pertenece a un usuario. Un usuario puede guardar muchos productos.',
};

const M2M = [
  { left: 'tb_products', right: 'tbc_categories', via: 'tbd_products_categories', label: 'Productos ↔ Categorías', detail: 'Un producto puede pertenecer a varias categorías y una categoría agrupa muchos productos.' },
  { left: 'tb_users', right: 'tb_products', via: 'tbd_users_wishlist_products', label: 'Usuarios ↔ Favoritos', detail: 'Cada usuario puede guardar muchos productos en su lista de deseos y un producto puede ser favorito de muchos usuarios.' },
  { left: 'tb_users', right: 'tb_products', via: 'tbd_products_users_providers', label: 'Usuarios ↔ Productos ofrecidos', detail: 'Un usuario puede ofrecer varios productos y un producto puede ser ofrecido por varios usuarios, con distintos tipos de propiedad.' },
  { left: 'tb_carts', right: 'tb_products', via: 'tbd_carts_items', label: 'Carritos ↔ Productos', detail: 'Un carrito contiene varios productos y un producto puede estar en varios carritos.' },
  { left: 'tb_buyer_orders', right: 'tb_products', via: 'tbd_order_items', label: 'Pedidos ↔ Productos', detail: 'Un pedido incluye varios productos y un producto puede aparecer en muchos pedidos.' },
];

const INSIGHTS = [
  { icon: '📊', tone: 'info', title: '7 de 25 tablas contienen datos', text: 'El respaldo concentra 92,259 registros en usuarios, personas, productos, categorías y sus tablas puente. Las 18 tablas restantes están creadas pero vacías.' },
  { icon: '🧩', tone: 'warn', title: 'Una relación sin FK declarada', text: 'tbd_products_categories.product_ID no tiene llave foránea hacia tb_products. La relación se muestra como inferida en el diagrama.' },
  { icon: '🧼', tone: 'warn', title: 'Detalles de legado a revisar', text: 'Dos tablas puente usan “0000-00-00 00:00:00” como valor por defecto y la columna avalaible_date conserva una errata. Conviene normalizarlos.' },
  { icon: '⚙️', tone: 'info', title: 'Esquema con automatización', text: 'El dump incluye 24 vistas de trazabilidad, 72 disparadores de auditoría, 6 procedimientos y 5 funciones que acompañan a las 25 tablas.' },
];

const BOOLEAN_NAMES = new Set(['status', 'is_default', 'is_primary', 'operation_status']);
const MONEY_HINTS = /(price|cost|amount|subtotal|total|base_cost)/i;
const KIND_LABELS = {
  text: { emoji: '📝', label: 'Texto', tone: 'text' },
  number: { emoji: '🔢', label: 'Número', tone: 'number' },
  money: { emoji: '💰', label: 'Monto', tone: 'money' },
  date: { emoji: '📅', label: 'Fecha/Hora', tone: 'date' },
  boolean: { emoji: '✅', label: 'Sí/No', tone: 'boolean' },
  enum: { emoji: '🏷️', label: 'Lista', tone: 'enum' },
  binary: { emoji: '🧩', label: 'Binario', tone: 'binary' },
  geo: { emoji: '📍', label: 'Ubicación', tone: 'geo' },
  email: { emoji: '✉️', label: 'Correo', tone: 'text' },
  phone: { emoji: '☎️', label: 'Teléfono', tone: 'text' },
  url: { emoji: '🔗', label: 'URL', tone: 'text' },
  currency: { emoji: '💱', label: 'Moneda', tone: 'enum' },
  secret: { emoji: '🔒', label: 'Secreto', tone: 'binary' },
};

function kindFor(col) {
  const n = col.name.toLowerCase();
  const t = col.baseType;
  if (n === 'password') return 'secret';
  if (n.includes('email')) return 'email';
  if (n.includes('phone')) return 'phone';
  if (n.includes('url')) return 'url';
  if (n === 'currency') return 'currency';
  if (n === 'latitude' || n === 'longitude') return 'geo';
  if (BOOLEAN_NAMES.has(col.name) && ['bit', 'tinyint', 'bool', 'boolean'].includes(t)) return 'boolean';
  if (t === 'enum' || t === 'set') return 'enum';
  if (['bit', 'binary', 'varbinary', 'blob', 'longblob', 'mediumblob', 'tinyblob'].includes(t)) return 'binary';
  if (['date', 'datetime', 'timestamp', 'time', 'year'].includes(t)) return 'date';
  if (['int', 'bigint', 'smallint', 'mediumint', 'tinyint', 'decimal', 'numeric', 'float', 'double', 'real'].includes(t)) {
    if (MONEY_HINTS.test(n)) return 'money';
    return 'number';
  }
  return 'text';
}

function sqlType(col) {
  return `${col.type.toUpperCase()}${col.unsigned ? ' UNSIGNED' : ''}`;
}

function cleanSample(v) {
  if (v == null) return null;
  if (typeof v !== 'string') v = String(v);
  v = v.replace(/\u0001/g, '1').replace(/\u0000/g, '0').replace(/\uFFFD/g, '·');
  v = v.replace(/\s+/g, ' ').trim();
  if (v.length > 72) v = v.slice(0, 69) + '…';
  return v;
}

function sampleFor(table, col, raw) {
  if (raw == null || raw === '') return null;
  if (col.name === 'password') return 'hash cifrado · oculto';
  if (col.name === 'currency' && raw.length === 3) return raw;
  if (['bit'].includes(col.baseType) || (col.baseType === 'tinyint' && BOOLEAN_NAMES.has(col.name))) {
    const isTrue = raw === '1' || raw === '\u0001' || raw === 'b\'1\'';
    return isTrue ? '1 · Sí' : '0 · No';
  }
  return cleanSample(raw);
}

function defaultFor(col) {
  if (col.default == null) return null;
  let d = String(col.default);
  if (/^b'([01]+)'$/.test(d)) d = d.match(/^b'([01]+)'$/)[1] === '1' ? '1' : '0';
  if (/current_timestamp\(\)/i.test(d)) d = 'CURRENT_TIMESTAMP';
  if (d === 'NULL') return null;
  return d;
}

/* Columnas que participan en CHECK */
const checksByColumn = {};
for (const t of schema.tables) {
  for (const chk of t.checks) {
    for (const c of t.columns) {
      const re = new RegExp('`?' + c.name + '`?', 'i');
      if (re.test(chk.expression)) {
        (checksByColumn[t.name + '.' + c.name] ||= []).push(chk.expression.replace(/`/g, ''));
      }
    }
  }
}

/* Índices por tabla */
const fksByTable = {};
for (const t of schema.tables) fksByTable[t.name] = t.foreignKeys;

const tables = schema.tables.map(t => {
  const meta = TABLE_META[t.name];
  if (!meta) throw new Error('Missing table meta for ' + t.name);
  const domain = DOMAINS.find(d => d.id === meta.domain);
  const fkCols = new Set(t.foreignKeys.flatMap(f => f.columns));
  const pkSet = new Set(t.primaryKey);
  const uniqueSingle = new Set(t.uniques.filter(u => u.columns.length === 1).map(u => u.columns[0]));
  const samples = schema.sampleValues[t.name] || [];

  const columns = t.columns.map(col => {
    const meaningKey = t.name + '.' + col.name;
    const meaning = COLUMN_META[meaningKey];
    if (!meaning) throw new Error('Missing column meta for ' + meaningKey);
    const kind = kindFor(col);
    const metaKind = KIND_LABELS[kind];
    const isPk = pkSet.has(col.name);
    const fk = t.foreignKeys.find(f => f.columns.includes(col.name));
    const fkTarget = fk ? {
      table: fk.refTable,
      column: fk.refColumns[fk.columns.indexOf(col.name)] || fk.refColumns[0],
      relationName: fk.name,
      composite: fk.columns.length > 1,
    } : null;
    const firstSample = samples.find(row => row[col.name] != null && row[col.name] !== '');
    const sample = sampleFor(t, col, firstSample ? firstSample[col.name] : null);
    return {
      name: col.name,
      type: sqlType(col),
      baseType: col.baseType,
      kind,
      kindLabel: metaKind.label,
      kindEmoji: metaKind.emoji,
      kindTone: metaKind.tone,
      meaning,
      isPk,
      isFk: Boolean(fk),
      fkTarget,
      isUnique: uniqueSingle.has(col.name),
      required: !col.nullable,
      nullable: col.nullable,
      autoIncrement: col.autoIncrement,
      default: defaultFor(col),
      onUpdate: col.onUpdate ? String(col.onUpdate).replace(/current_timestamp\(\)/i, 'CURRENT_TIMESTAMP') : null,
      enumValues: col.enumValues,
      sample,
      checks: checksByColumn[meaningKey] || [],
      compositePk: isPk && t.primaryKey.length > 1,
    };
  });

  const outgoing = schema.relationships.filter(r => r.from === t.name);
  const incoming = schema.relationships.filter(r => r.to === t.name);
  const relationCount = outgoing.length + incoming.length;
  const empty = schema.rowCounts[t.name] === 0;
  const isJunction = (meta.tags || []).includes('Entidad asociativa');

  return {
    name: t.name,
    friendly: meta.friendly,
    description: meta.description,
    domain: meta.domain,
    domainLabel: domain.label,
    domainShort: domain.short,
    icon: meta.icon,
    tags: meta.tags || [],
    notice: meta.notice || null,
    defaultExpanded: Boolean(meta.defaultExpanded),
    rowCount: schema.rowCounts[t.name],
    empty,
    isJunction,
    columnCount: columns.length,
    pkCount: t.primaryKey.length,
    relationCount,
    outgoingCount: outgoing.length,
    incomingCount: incoming.length,
    columns,
    checks: t.checks,
    autoIncrement: t.autoIncrement,
    fkColumns: [...fkCols],
    primaryKey: t.primaryKey,
  };
});

const tableByName = new Map(tables.map(t => [t.name, t]));

const relationships = schema.relationships.map((r, i) => {
  const key = `${r.from}.${r.fromColumns.join(',')}->${r.to}.${r.toColumns.join(',')}`;
  const label = RELATION_LABELS[key];
  if (!label) throw new Error('Missing relation label for ' + key);
  return {
    id: 'rel-' + i,
    from: r.from,
    to: r.to,
    fromColumns: r.fromColumns,
    toColumns: r.toColumns,
    cardinality: r.cardinality,
    onDelete: r.onDelete,
    onUpdate: r.onUpdate,
    label,
    inferred: false,
    fromFriendly: tableByName.get(r.from)?.friendly || '',
    toFriendly: tableByName.get(r.to)?.friendly || '',
  };
});

// Relación inferida: el puente de categorías no declara FK hacia productos.
const inferred = {
  id: 'rel-inferred-product-category',
  from: 'tbd_products_categories',
  to: 'tb_products',
  fromColumns: ['product_ID'],
  toColumns: ['ID'],
  cardinality: '1:N',
  onDelete: null,
  onUpdate: null,
  label: 'Cada clasificación apunta a un producto del catálogo. La relación se deduce por el nombre de la columna, pero el dump no declara la llave foránea.',
  inferred: true,
  fromFriendly: tableByName.get('tbd_products_categories')?.friendly || '',
  toFriendly: tableByName.get('tb_products')?.friendly || '',
};

const allRelationships = [...relationships, inferred];

const totalRows = Object.values(schema.rowCounts).reduce((a, b) => a + b, 0);
const totalColumns = tables.reduce((a, t) => a + t.columns.length, 0);
const populatedTables = tables.filter(t => !t.empty).length;

const DB = {
  meta: {
    database: schema.meta.database,
    host: schema.meta.host,
    serverVersion: schema.meta.serverVersion,
    sourceFile: 'db_test_7bb.sql',
    dumpDate: '16 de noviembre de 2026',
    dumpTimestamp: '2026-11-16 16:21:22',
    engine: 'InnoDB',
    charset: 'utf8mb4',
    tableCount: tables.length,
    viewCount: 24,
    triggerCount: 72,
    procedureCount: 6,
    functionCount: 5,
    relationshipCount: allRelationships.length,
    declaredRelationshipCount: relationships.length,
    columnCount: totalColumns,
    totalRows,
    populatedTables,
    emptyTables: tables.length - populatedTables,
    parsedAt: new Date().toISOString(),
  },
  domains: DOMAINS,
  tables,
  relationships: allRelationships,
  manyToMany: M2M,
  insights: INSIGHTS,
};

fs.writeFileSync(
  path.join(root, 'data.js'),
  '/* Generado automáticamente desde db_test_7bb.sql. */\nwindow.DB = ' + JSON.stringify(DB, null, 2) + ';\n'
);

console.log('Wrote data.js');
console.log('Tables:', tables.length, 'Columns:', totalColumns, 'Relations:', allRelationships.length, 'Rows:', totalRows);
console.log('Missing sample tables:', tables.filter(t => t.empty).map(t => t.name).join(', '));
