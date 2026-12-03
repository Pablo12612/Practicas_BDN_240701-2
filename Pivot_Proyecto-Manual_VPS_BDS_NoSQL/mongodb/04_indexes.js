db = db.getSiblingDB('pivot_db');

// Índices justificados
db.col_users_adress.createIndex({ pg_user_id: 1 });
db.col_products_reviews.createIndex({ pg_product_id: 1, rating: -1 });
db.col_shipment_tracking.createIndex({ tracking_code: 1 }, { unique: true });
db.col_shipment_tracking.createIndex({ status: 1 });
db.col_logs.createIndex({ timestamp: -1 });

print("04_indexes completado.");
