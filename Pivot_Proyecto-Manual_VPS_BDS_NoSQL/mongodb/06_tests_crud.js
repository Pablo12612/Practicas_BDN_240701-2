db = db.getSiblingDB('pivot_db');
print("Total direcciones:", db.col_users_adress.countDocuments());
print("Total reseñas:", db.col_products_reviews.countDocuments());
print("Total envíos:", db.col_shipment_tracking.countDocuments());
